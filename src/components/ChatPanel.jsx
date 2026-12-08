import { useEffect, useState } from 'react'
import Markdown, { hexGlyph } from './Markdown.jsx'

const SUGGESTIONS = {
  ditian: ['这个 offer 要不要接？', '这笔合作能不能做？', '现在换城市合适吗？'],
  qiancheng: ['未来三年我该往哪走？', '我适合自己搭盘子还是挂靠平台？', '这十年是发力期还是打地基？'],
}

export default function ChatPanel({
  agent,
  state,
  mineState,
  reading,
  streamText,
  streaming,
  llm,
  onAsk,
  onFollowup,
  onEnd,
  onLeave,
  onClose,
}) {
  const [question, setQuestion] = useState('')
  const [follow, setFollow] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    setQuestion('')
    setFollow('')
    setSending(false)
  }, [reading?.id])

  useEffect(() => {
    if (reading?.question) setSending(false)
  }, [reading?.question])

  useEffect(() => {
    if (!sending) return undefined
    const timer = setTimeout(() => setSending(false), 9000)
    return () => clearTimeout(timer)
  }, [sending])

  const queued = mineState?.status === 'queued' && !reading
  const isServing = mineState?.status === 'serving' || reading
  const statusOpen = reading?.status === 'open'
  const statusStreaming = reading?.status === 'streaming' || (streaming && reading)
  const statusDone = reading?.status === 'done'

  function submitQuestion(event) {
    event.preventDefault()
    const text = question.trim()
    if (text.length < 4 || sending) return
    setSending(true)
    onAsk(text)
  }

  function submitFollow(event) {
    event.preventDefault()
    const text = follow.trim()
    if (!text || streaming) return
    onFollowup(text)
    setFollow('')
  }

  return (
    <aside className="chat-panel">
      <header className="chat-head">
        <div className="agent-orb" style={{ '--agent-color': agent.color }}>
          {agent.name.slice(0, 1)}
        </div>
        <div className="chat-title">
          <h3>
            {agent.name}
            <span>{agent.subtitle}</span>
          </h3>
          <p>
            <i className={state?.busy ? 'dot busy' : 'dot'} />
            {state?.busy
              ? `正在陪伴${state.activeName || '一位访客'}`
              : '灯下候着，可问'}
            {!llm?.enabled && <em className="demo-tag">本地演示</em>}
          </p>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="收起">
          ×
        </button>
      </header>

      <div className="chat-body">
        {queued && (
          <div className="queue-view">
            <div className="queue-count">
              <span>你在第</span>
              <strong>{mineState.position}</strong>
              <span>位</span>
            </div>
            <p>
              {state?.activeName
                ? `${state.activeName} 正在问卦，轮到你时这里会自动亮起。`
                : '前面的人问完，就轮到你。'}
            </p>
            <div className="queue-meta">
              <div>
                <b>{state?.queueLength ?? 0}</b>
                <span>人等候</span>
              </div>
              <div>
                <b>{state?.busy ? '问卦中' : '即将开始'}</b>
                <span>灵官状态</span>
              </div>
            </div>
            <button className="ghost-btn" onClick={() => onLeave(agent.id)}>
              先离开队列
            </button>
          </div>
        )}

        {!queued && statusOpen && (
          <div className="ask-view">
            <div className="speech agent">{agent.intro}</div>
            <form onSubmit={submitQuestion}>
              <label className="ask-label">
                把要问的事写具体
                <span>有具体选项、时间点，判断才有落点</span>
              </label>
              <textarea
                value={question}
                maxLength={500}
                rows={5}
                placeholder={
                  agent.id === 'ditian'
                    ? '例如：下个月要不要接这个合作？对方靠不靠得住？'
                    : '例如：未来三年我该继续做现在的方向，还是换一条路？'
                }
                onChange={(e) => setQuestion(e.target.value)}
                autoFocus
              />
              <div className="chips">
                {SUGGESTIONS[agent.id]?.map((item) => (
                  <button type="button" key={item} onClick={() => setQuestion(item)}>
                    {item}
                  </button>
                ))}
              </div>
              <button className="primary-btn" type="submit" disabled={sending || question.trim().length < 4}>
                {sending ? '正在落卦…' : '落卦'}
              </button>
              <p className="ask-foot">
                落卦后本轮问题不可更改；起卦时间会被记录在卦书里。
              </p>
            </form>
          </div>
        )}

        {(statusStreaming || (statusDone && reading)) && (
          <div className="reading-view">
            <div className="speech user">{reading.question}</div>

            {reading.hexagram && (
              <div className="hex-card">
                <div className="hex-main">
                  <span className="hex-glyph">{hexGlyph(reading.hexagram.ben?.num)}</span>
                  <div>
                    <strong>{reading.hexagram.ben?.name}</strong>
                    <span>{reading.hexagram.movingName}爻动</span>
                  </div>
                </div>
                <div className="hex-relations">
                  <div>
                    <span>互卦</span>
                    <b>{reading.hexagram.hu?.name}</b>
                  </div>
                  <div>
                    <span>之卦</span>
                    <b>{reading.hexagram.zhi?.name}</b>
                  </div>
                  <div>
                    <span>体用</span>
                    <b>{reading.hexagram.relation?.text}</b>
                  </div>
                </div>
              </div>
            )}

            {statusStreaming && !statusDone && (
              <div className="speech agent stream">
                {streamText ? (
                  <Markdown>{streamText}</Markdown>
                ) : (
                  <span className="thinking">
                    <i />
                    <i />
                    <i />
                    正在观盘
                  </span>
                )}
                {streaming && streamText && <span className="caret" />}
              </div>
            )}

            {statusDone && (
              <>
                <div className="speech agent">
                  <Markdown>{reading.summary}</Markdown>
                </div>

                {reading.followups?.map((item, index) => (
                  <div key={index} className="follow-block">
                    <div className="speech user">{item.question}</div>
                    <div className="speech agent">
                      <Markdown>{item.answer}</Markdown>
                    </div>
                  </div>
                ))}

                {statusDone && streaming && streamText && (
                  <div className="speech agent stream">
                    <Markdown>{streamText}</Markdown>
                    <span className="caret" />
                  </div>
                )}

                {statusDone && streaming && !streamText && (
                  <div className="speech agent stream">
                    <span className="thinking">
                      <i />
                      <i />
                      <i />
                      正在续断
                    </span>
                  </div>
                )}

                {reading.demo && (
                  <div className="demo-note">
                    {llm?.enabled
                      ? '模型调用失败，已切换为本地排盘演示。请检查密钥、接口地址或网络后重试。'
                      : '当前为本地排盘演示，只输出规则能判定的部分。在项目根目录的 .env 中填入 LLM_API_KEY 并重启服务，即可获得完整 agent 解读。'}
                  </div>
                )}

                <div className="reading-actions">
                  <a
                    className="primary-btn"
                    href={`/reading/${reading.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    查看完整卦书
                  </a>
                  <button className="ghost-btn" onClick={onEnd}>
                    问完了，让位
                  </button>
                </div>

                {llm?.enabled && (
                  <form className="follow-form" onSubmit={submitFollow}>
                    <input
                      value={follow}
                      maxLength={300}
                      placeholder="还想追问一句？"
                      onChange={(e) => setFollow(e.target.value)}
                      disabled={streaming}
                    />
                    <button type="submit" disabled={streaming || !follow.trim()}>
                      追问
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        )}

        {!queued && !reading && !statusOpen && !isServing && (
          <div className="ask-view">
            <div className="speech agent">{agent.intro}</div>
            <p className="muted">走到灵官面前，按 E 或点击供桌开始排队。</p>
          </div>
        )}
      </div>
    </aside>
  )
}
