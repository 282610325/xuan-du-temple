import { useEffect, useMemo, useRef, useState } from 'react'
import JoinGate from './components/JoinGate.jsx'
import TempleScene from './components/TempleScene.jsx'
import HUD from './components/HUD.jsx'
import ChatPanel from './components/ChatPanel.jsx'
import HistoryPanel from './components/HistoryPanel.jsx'
import ResultPage from './components/ResultPage.jsx'
import ShopPanel from './components/ShopPanel.jsx'
import useTemple from './hooks/useTemple.js'
import { clearUid, getStoredUid, loadProfile } from './api.js'
import { AGENT_POSITIONS, ATTENDANT } from './config.js'

function TemplePage({ user, llm, onReset }) {
  const temple = useTemple(user, llm)
  const [nearAgent, setNearAgent] = useState(null)
  const [panelAgent, setPanelAgent] = useState(null)
  const [shopOpen, setShopOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const joystick = useRef({ x: 0, y: 0 })

  const online = useMemo(
    () => new Set(temple.players.map((p) => p.id)).size,
    [temple.players],
  )

  useEffect(() => {
    if (temple.panelAgent) setPanelAgent(temple.panelAgent)
  }, [temple.panelAgent])

  useEffect(() => {
    if (!temple.panelAgent) setPanelAgent(null)
  }, [temple.panelAgent])

  useEffect(() => {
    if (temple.reading?.id) setPanelAgent(temple.reading.agent)
  }, [temple.reading?.id, temple.reading?.agent])

  const openAgent = (agentId) => {
    if (!agentId) return
    if (agentId === ATTENDANT.id) {
      setShopOpen(true)
      return
    }
    setShopOpen(false)
    if (temple.reading?.agent === agentId || temple.mine[agentId]) {
      setPanelAgent(agentId)
      return
    }
    setPanelAgent(agentId)
    temple.requestAgent(agentId)
  }

  const panelConfig = panelAgent ? AGENT_POSITIONS[panelAgent] : null
  const panelReading = temple.reading?.agent === panelAgent ? temple.reading : null

  return (
    <div className="temple">
      <TempleScene
        user={user}
        players={temple.players}
        agents={temple.agents}
        mine={temple.mine}
        joystick={joystick}
        sendMove={temple.sendMove}
        onNearAgent={setNearAgent}
        onRequestAgent={openAgent}
      />

      <HUD
        user={user}
        online={online}
        connected={temple.connected}
        llm={temple.llm}
        mine={temple.mine}
        incense={temple.incense}
        nearAgent={nearAgent}
        panelAgent={panelAgent}
        joystick={joystick}
        toast={temple.toast}
        onOpenAgent={openAgent}
        onOpenHistory={() => setHistoryOpen(true)}
        onReset={onReset}
      />

      {panelConfig && (
        <ChatPanel
          agent={panelConfig}
          state={temple.agents[panelAgent]}
          mineState={temple.mine[panelAgent]}
          reading={panelReading}
          streamText={temple.streamText}
          streaming={temple.streaming}
          llm={temple.llm}
          onAsk={temple.ask}
          onFollowup={temple.followup}
          onEnd={temple.endReading}
          onLeave={temple.leaveQueue}
          onClose={() => setPanelAgent(null)}
        />
      )}

      <HistoryPanel
        open={historyOpen}
        uid={user.id}
        onClose={() => setHistoryOpen(false)}
        onOpenReading={(id) => window.open(`/reading/${id}`, '_blank', 'noopener')}
      />

      {shopOpen && (
        <ShopPanel
          uid={user.id}
          incense={temple.incense}
          onClose={() => setShopOpen(false)}
          onBalance={temple.setIncense}
        />
      )}

      {temple.fatal && (
        <div className="fatal-mask">
          <div className="fatal-card">
            <h2>连接已失效</h2>
            <p>{temple.fatal}</p>
            <button className="primary-btn" onClick={onReset}>
              重新建档
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [route, setRoute] = useState(window.location.pathname)
  const [user, setUser] = useState(null)
  const [llm, setLlm] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (route.startsWith('/reading/')) {
      setLoading(false)
      return
    }
    const uid = getStoredUid()
    if (!uid) {
      setLoading(false)
      return
    }
    loadProfile(uid)
      .then((data) => {
        setUser(data.user)
        setLlm(data.llm)
      })
      .catch(() => clearUid())
      .finally(() => setLoading(false))
  }, [route])

  const readingMatch = route.match(/^\/reading\/([0-9a-f-]{36})$/i)
  if (readingMatch) {
    return <ResultPage id={readingMatch[1]} />
  }

  if (loading) {
    return (
      <div className="boot">
        <div className="boot-seal">玄</div>
        <p>正在推开山门…</p>
      </div>
    )
  }

  if (!user) {
    return (
      <JoinGate
        onDone={(nextUser, nextLlm) => {
          setUser(nextUser)
          setLlm(nextLlm)
        }}
      />
    )
  }

  return (
    <TemplePage
      user={user}
      llm={llm}
      onReset={() => {
        clearUid()
        window.location.href = '/'
      }}
    />
  )
}
