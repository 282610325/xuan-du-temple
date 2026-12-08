import { useRef, useState } from 'react'
import { AGENT_POSITIONS, ATTENDANT } from '../config.js'

function Joystick({ stick }) {
  const base = useRef(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const dragging = useRef(false)

  const update = (event) => {
    if (!base.current) return
    const rect = base.current.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    let dx = event.clientX - cx
    let dy = event.clientY - cy
    const max = rect.width * 0.34
    const len = Math.hypot(dx, dy)
    if (len > max) {
      dx = (dx / len) * max
      dy = (dy / len) * max
    }
    setKnob({ x: dx, y: dy })
    stick.current = { x: dx / max, y: dy / max }
  }

  const end = () => {
    dragging.current = false
    setKnob({ x: 0, y: 0 })
    stick.current = { x: 0, y: 0 }
  }

  return (
    <div
      className="joystick"
      ref={base}
      onPointerDown={(e) => {
        dragging.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        update(e)
      }}
      onPointerMove={(e) => dragging.current && update(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  )
}

export default function HUD({
  user,
  online,
  connected,
  llm,
  mine,
  incense,
  nearAgent,
  panelAgent,
  onOpenAgent,
  onOpenHistory,
  onReset,
  joystick,
  toast,
}) {
  const [confirmReset, setConfirmReset] = useState(false)
  const near =
    nearAgent === ATTENDANT.id
      ? ATTENDANT
      : nearAgent
        ? AGENT_POSITIONS[nearAgent]
        : null

  const queueChip = Object.entries(mine).find(([, value]) => value?.status === 'queued')
  const servingChip = Object.entries(mine).find(([, value]) => value?.status === 'serving')

  return (
    <>
      <div className="hud-top">
        <div className="hud-brand">
          <span className="mini-seal">玄</span>
          <div>
            <strong>玄都观</strong>
            <span>
              {user.name}
              <i>
                {user.birthDateSolar || user.birthDate} {user.birthTime}
              </i>
            </span>
          </div>
        </div>

        <div className="hud-actions">
          <div className="incense-pill" title="已添香火">
            <span>香</span>
            香火 <b>{incense ?? 0}</b> 根
          </div>
          <div className={`online-pill ${connected ? 'on' : ''}`}>
            <i />
            {connected ? `${online} 人在殿中` : '正在连接…'}
          </div>
          <div className={`ai-pill ${llm?.enabled ? 'on' : ''}`}>
            {llm?.enabled ? `AI · ${llm.model}` : '排盘演示模式'}
          </div>
          <button className="hud-btn" onClick={onOpenHistory}>
            卦书
          </button>
          <button
            className={`hud-btn subtle ${confirmReset ? 'danger' : ''}`}
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true)
                setTimeout(() => setConfirmReset(false), 4000)
              } else {
                onReset()
              }
            }}
          >
            {confirmReset ? '确认重新建档？' : '重新建档'}
          </button>
        </div>
      </div>

      {(queueChip || servingChip) && panelAgent === null && (
        <div className="session-chip" onClick={() => onOpenAgent((queueChip || servingChip)[0])}>
          <span className="pulse-dot" />
          {servingChip
            ? `${AGENT_POSITIONS[servingChip[0]]?.name || '灵官'} 正在等你`
            : `${AGENT_POSITIONS[queueChip[0]]?.name || '灵官'} · 你在第 ${queueChip[1].position} 位`}
          <em>打开</em>
        </div>
      )}

      <div className="hud-bottom">
        <div className="controls-hint">
          <span><b>WASD</b> 行走</span>
          <span><b>拖拽</b> 转视角</span>
          <span><b>滚轮</b> 远近</span>
          <span><b>E</b> 问卦</span>
        </div>

        <div className="mobile-controls">
          <Joystick stick={joystick} />
          <button
            className={`interact-btn ${near ? 'show' : ''}`}
            disabled={!near}
            onClick={() => near && onOpenAgent(near.id)}
          >
            {near
              ? near.id === ATTENDANT.id
                ? `找${near.name}添香火`
                : `向${near.name}问卦`
              : '走近看看'}
          </button>
        </div>

        {near && panelAgent === null && (
          <button className="near-prompt" onClick={() => onOpenAgent(near.id)}>
            <span className="key">E</span>
            {near.id === ATTENDANT.id ? (
              <>
                找 <b>{near.name}</b> 添香火
              </>
            ) : (
              <>
                向 <b>{near.name}</b> 问卦
              </>
            )}
            <em>{near.hint}</em>
          </button>
        )}
      </div>

      {toast && (
        <div className={`toast ${toast.type || ''}`} key={toast.at}>
          {toast.message}
        </div>
      )}
    </>
  )
}
