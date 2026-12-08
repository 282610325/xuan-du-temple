import { useCallback, useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { spawnFor } from '../config.js'

export default function useTemple(user, initialLlm) {
  const socketRef = useRef(null)
  const [connected, setConnected] = useState(false)
  const [players, setPlayers] = useState([])
  const [agents, setAgents] = useState({})
  const [mine, setMine] = useState({})
  const [reading, setReading] = useState(null)
  const [streamText, setStreamText] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [llm, setLlm] = useState(initialLlm || null)
  const [incense, setIncense] = useState(user.incense || 0)
  const [toast, setToast] = useState(null)
  const [fatal, setFatal] = useState('')

  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'] })
    socketRef.current = socket

    const showToast = (message, type = 'info') => setToast({ message, type, at: Date.now() })

    socket.on('connect', () => {
      setConnected(true)
      socket.emit('hello', { uid: user.id, spawn: spawnFor(user.id) })
    })
    socket.on('disconnect', () => setConnected(false))
    socket.on('welcome', (data) => {
      setAgents(data.agents || {})
      setLlm(data.llm || null)
      if (typeof data.incense === 'number') setIncense(data.incense)
    })
    socket.on('incense:update', (data) => {
      if (typeof data?.incense === 'number') setIncense(data.incense)
    })
    socket.on('players', (list) => setPlayers(list || []))
    socket.on('agents:state', (state) => setAgents(state || {}))
    socket.on('queue:mine', (data) => setMine(data.mine || {}))

    socket.on('reading:ready', ({ reading: row }) => {
      setReading(row)
      setStreamText('')
      setFollowDraft('')
      setStreaming(false)
    })
    socket.on('reading:started', ({ reading: row }) => {
      setReading(row)
      setStreamText('')
      setStreaming(true)
    })
    socket.on('reading:delta', (data) => {
      if (data?.followup) {
        setStreamText('')
        setStreaming(true)
        return
      }
      if (data?.text) {
        setStreamText((prev) => prev + data.text)
        setStreaming(true)
      }
    })
    socket.on('reading:error', (data) => {
      setStreamText('')
      setStreaming(false)
      if (data?.message) showToast(data.message, 'warn')
    })
    socket.on('reading:done', ({ reading: row, note }) => {
      setReading(row)
      setStreaming(false)
      setStreamText('')
      if (note) showToast(note, 'warn')
    })
    socket.on('reading:followup-done', ({ followup }) => {
      setReading((prev) =>
        prev
          ? { ...prev, followups: [...(prev.followups || []), followup] }
          : prev,
      )
      setFollowDraft('')
      setStreaming(false)
    })
    socket.on('reading:ended', () => {
      setReading(null)
      setStreamText('')
      setFollowDraft('')
      setStreaming(false)
    })
    socket.on('notice', (data) => {
      if (data?.message) showToast(data.message, data.type || 'info')
    })
    socket.on('fatal', (data) => {
      setFatal(data?.message || '连接失效')
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [user.id])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 4200)
    return () => clearTimeout(timer)
  }, [toast])

  const sendMove = useCallback((x, z, ry, moving) => {
    socketRef.current?.emit('move', { x, z, ry, moving })
  }, [])

  const requestAgent = useCallback((agentId) => {
    socketRef.current?.emit('queue:join', { agent: agentId })
  }, [])

  const leaveQueue = useCallback((agentId) => {
    socketRef.current?.emit('queue:leave', { agent: agentId })
  }, [])

  const ask = useCallback((question) => {
    socketRef.current?.emit('reading:ask', { question })
  }, [])

  const followup = useCallback((text) => {
    socketRef.current?.emit('reading:followup', { text })
  }, [])

  const endReading = useCallback(() => {
    socketRef.current?.emit('reading:end')
  }, [])

  const queuedAgent = Object.keys(mine).find((id) => mine[id]?.status === 'queued')
  const servingAgent = Object.keys(mine).find((id) => mine[id]?.status === 'serving')
  const panelAgent = reading?.agent || servingAgent || queuedAgent || null

  return {
    connected,
    players,
    agents,
    mine,
    reading,
    streamText,
    streaming,
    llm,
    incense,
    setIncense,
    toast,
    fatal,
    panelAgent,
    queuedAgent,
    servingAgent,
    sendMove,
    requestAgent,
    leaveQueue,
    ask,
    followup,
    endReading,
  }
}
