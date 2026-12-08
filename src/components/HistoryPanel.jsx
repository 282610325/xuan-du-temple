import { useEffect, useState } from 'react'
import { loadProfile } from '../api.js'

function formatTime(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

export default function HistoryPanel({ open, uid, onClose, onOpenReading }) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !uid) return
    let alive = true
    setLoading(true)
    setError('')
    loadProfile(uid)
      .then((data) => {
        if (alive) setRows(data.readings || [])
      })
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [open, uid])

  if (!open) return null

  return (
    <div className="history-mask" onClick={onClose}>
      <aside className="history-panel" onClick={(e) => e.stopPropagation()}>
        <header>
          <div>
            <h3>我的卦书</h3>
            <p>每一卦都记着起卦时间、所问原文和判定结果。</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="history-list">
          {loading && <p className="muted">正在翻检旧卷…</p>}
          {error && <p className="form-error">{error}</p>}
          {!loading && !error && rows.length === 0 && (
            <div className="empty-history">
              <span>卷</span>
              <p>还没有卦书。</p>
              <p>走到殿中灵官面前，问第一卦。</p>
            </div>
          )}
          {rows.map((row) => (
            <button
              key={row.id}
              className="history-item"
              onClick={() => onOpenReading(row.id)}
            >
              <div className="history-meta">
                <em className={row.agent}>{row.agentName || (row.agent === 'ditian' ? '地天盘' : '前程盘')}</em>
                <span>{formatTime(row.createdAt)}</span>
              </div>
              <h4>{row.question}</h4>
              <p>{row.summary}</p>
            </button>
          ))}
        </div>

        <footer>
          <p>卦书只在本机保存，链接可自行留存。</p>
        </footer>
      </aside>
    </div>
  )
}
