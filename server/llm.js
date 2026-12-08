const API_KEY = process.env.LLM_API_KEY || ''
const BASE_URL = (process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, '')
const MODEL = process.env.LLM_MODEL || 'deepseek-chat'

export const llmEnabled = Boolean(API_KEY)

export const llmInfo = {
  enabled: llmEnabled,
  model: llmEnabled ? MODEL : '本地排盘演示模式',
}

/**
 * 调用 OpenAI 兼容的流式接口，逐段产出文本。
 */
export async function* streamLLM({ messages, maxTokens = 3200, temperature = 0.7, signal }) {
  if (!llmEnabled) throw new Error('未配置 LLM_API_KEY')

  const timeout = AbortSignal.timeout(180_000)
  const combined = signal ? AbortSignal.any([timeout, signal]) : timeout

  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      stream: true,
      temperature,
      max_tokens: maxTokens,
    }),
    signal: combined,
  })

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`模型接口返回 ${res.status}：${body.slice(0, 300)}`)
  }
  if (!res.body) throw new Error('模型接口没有返回流式内容')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')

      let index
      while ((index = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, index)
        buffer = buffer.slice(index + 2)
        for (const line of block.split('\n')) {
          const trimmed = line.trim()
          if (!trimmed.startsWith('data:')) continue
          const payload = trimmed.slice(5).trim()
          if (!payload || payload === '[DONE]') continue
          try {
            const json = JSON.parse(payload)
            const text = json.choices?.[0]?.delta?.content
            if (text) yield text
          } catch {
            // 忽略心跳或无法解析的片段
          }
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}
