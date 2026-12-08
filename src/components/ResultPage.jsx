import { useEffect, useState } from 'react'
import { loadReading } from '../api.js'
import Markdown, { hexGlyph } from './Markdown.jsx'

function formatTime(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

export default function ResultPage({ id }) {
  const [reading, setReading] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    loadReading(id)
      .then((data) => alive && setReading(data.reading))
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [id])

  if (error) {
    return (
      <div className="result-page">
        <div className="result-empty">
          <h1>这封卦书不在了</h1>
          <p>{error}</p>
          <a href="/">回到玄都观</a>
        </div>
      </div>
    )
  }

  if (!reading) {
    return (
      <div className="result-loading">
        <span className="spinner" />
        正在展卷…
      </div>
    )
  }

  const isDitian = reading.agent === 'ditian'

  return (
    <div className={`result-page ${isDitian ? 'gold' : 'jade'}`}>
      <header className="result-nav">
        <a className="result-brand" href="/">
          <span>玄</span>
          玄都观
        </a>
        <div>
          <button
            className="paper-btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(window.location.href)
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              } catch {
                /* ignore */
              }
            }}
          >
            {copied ? '已复制' : '复制链接'}
          </button>
          <button className="paper-btn" onClick={() => window.print()}>
            打印
          </button>
          <a className="paper-btn primary" href="/">
            回到殿中
          </a>
        </div>
      </header>

      <main className="scroll-paper">
        <div className="paper-watermark">{isDitian ? '地天盘' : '前程盘'}</div>

        <div className="result-head">
          <p className="result-eyebrow">
            {isDitian ? '地形与天气 · 三层校验' : '可行域 · 节奏 · 窗口'}
          </p>
          <h1>{isDitian ? '地天盘卦书' : '前程盘卦书'}</h1>
          <div className="result-meta">
            <span>问卦人 · {reading.name}</span>
            <span>问于 {formatTime(reading.createdAt)}</span>
            <span>编号 {reading.id.slice(0, 8)}</span>
          </div>
        </div>

        <section className="result-question">
          <span>所问</span>
          <p>{reading.question}</p>
        </section>

        {reading.hexagram && (
          <section className="result-hex">
            <div className="hex-main big">
              <span className="hex-glyph">{hexGlyph(reading.hexagram.ben?.num)}</span>
              <div>
                <em>本卦</em>
                <strong>
                  第{reading.hexagram.ben?.num}卦 · {reading.hexagram.ben?.name}
                </strong>
                <span>{reading.hexagram.movingName}爻动</span>
              </div>
            </div>
            <div className="hex-grid">
              <div>
                <span>互卦</span>
                <b>{reading.hexagram.hu?.name}</b>
              </div>
              <div>
                <span>之卦</span>
                <b>{reading.hexagram.zhi?.name}</b>
              </div>
              <div>
                <span>体卦</span>
                <b>
                  {reading.hexagram.body?.name}（{reading.hexagram.body?.element}）
                </b>
              </div>
              <div>
                <span>用卦</span>
                <b>
                  {reading.hexagram.use?.name}（{reading.hexagram.use?.element}）
                </b>
              </div>
            </div>
            <p className="hex-relation">体用：{reading.hexagram.relation?.text}</p>
            <p className="hex-time">
              起卦方式：{reading.hexagram.method} ·{' '}
              {formatTime(reading.hexagram.castAt)}
            </p>
          </section>
        )}

        <article className="result-report">
          <Markdown>{reading.report}</Markdown>
        </article>

        {reading.followups?.length > 0 && (
          <section className="result-follow">
            <h2>后续追问</h2>
            {reading.followups.map((item, index) => (
              <div key={index} className="follow-item">
                <h3>问 · {item.question}</h3>
                <Markdown>{item.answer}</Markdown>
              </div>
            ))}
          </section>
        )}

        <footer className="result-foot">
          <div className="foot-seal">玄</div>
          <p>
            本卦书由本机排盘引擎与值事 agent 生成。命理与占卜内容仅供自我参照，
            不构成医疗、法律或投资建议。地天盘与前途六宫分组为本机技能自造的方法，
            不是古籍定论，未经大样本验证。
          </p>
          <p className="foot-small">
            {isDitian
              ? '记录方式：起卦在提问之后、看到结果之前，起卦时间可追溯。'
              : '时间按出生信息精确起盘；若出生时间有偏差，本报告需重排。'}
          </p>
        </footer>
      </main>
    </div>
  )
}
