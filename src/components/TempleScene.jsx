import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import Temple from './Temple.jsx'
import Avatar from './Avatar.jsx'
import { AGENT_POSITIONS, ATTENDANT, spawnFor } from '../config.js'

const SPEED = 4.6
const APPROACH_OFFSET = 3.9

function shortestAngle(from, to) {
  let diff = (to - from) % (Math.PI * 2)
  if (diff > Math.PI) diff -= Math.PI * 2
  if (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

function RemotePlayer({ player }) {
  const ref = useRef()
  const target = useMemo(() => new THREE.Vector3(player.x, 0, player.z), [])
  useFrame((_, delta) => {
    if (!ref.current) return
    target.set(player.x, 0, player.z)
    ref.current.position.lerp(target, 1 - Math.exp(-10 * delta))
    const desired = player.ry || 0
    ref.current.rotation.y += shortestAngle(ref.current.rotation.y, desired) * Math.min(1, delta * 8)
  })
  return (
    <group ref={ref} position={[player.x, 0, player.z]}>
      <Avatar avatar={player.avatar} name={player.name} moving={player.moving} />
    </group>
  )
}

function SceneContent({
  user,
  players,
  agents,
  mine,
  sendMove,
  onNearAgent,
  onRequestAgent,
  joystick,
}) {
  const { camera, gl, size } = useThree()
  const local = useRef()
  const initial = useMemo(() => spawnFor(user.id), [user.id])
  const narrow = size.width / size.height < 0.85
  const position = useRef(new THREE.Vector3(initial.x, 0, initial.z))
  const target = useRef(null)
  const yaw = useRef(0)
  const distance = useRef(narrow ? 13 : 9.2)
  const pitch = useRef(0)
  const keys = useRef({})
  const lastSent = useRef(0)
  const lastPos = useRef(new THREE.Vector3(initial.x, 0, initial.z))
  const nearRef = useRef(null)
  const dragMoved = useRef(false)
  const [moving, setMoving] = useState(false)

  useEffect(() => {
    distance.current = size.width / size.height < 0.85 ? 13 : 9.2
  }, [size.width, size.height])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return
      keys.current[e.key.toLowerCase()] = true
      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault()
        if (nearRef.current) onRequestAgent(nearRef.current)
      }
    }
    const onKeyUp = (e) => {
      keys.current[e.key.toLowerCase()] = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [onRequestAgent])

  useEffect(() => {
    const el = gl.domElement
    let dragging = false
    let moved = 0
    let lastX = 0
    let lastY = 0

    const down = (e) => {
      dragging = true
      moved = 0
      dragMoved.current = false
      lastX = e.clientX
      lastY = e.clientY
    }
    const move = (e) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      moved += Math.abs(dx) + Math.abs(dy)
      if (moved > 8) dragMoved.current = true
      yaw.current -= dx * 0.005
      pitch.current = THREE.MathUtils.clamp(pitch.current + dy * 0.012, -1.8, 4.5)
    }
    const up = () => {
      dragging = false
    }
    const wheel = (e) => {
      distance.current = THREE.MathUtils.clamp(distance.current + e.deltaY * 0.008, 5.5, 15)
    }

    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    el.addEventListener('wheel', wheel, { passive: true })
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [gl])

  const approach = (agentId) => {
    if (agentId === ATTENDANT.id) {
      target.current = new THREE.Vector3(ATTENDANT.x, 0, ATTENDANT.z + 2.2)
      return
    }
    const agent = AGENT_POSITIONS[agentId]
    if (!agent) return
    target.current = new THREE.Vector3(agent.x, 0, agent.z + APPROACH_OFFSET)
  }

  const handleAgentClick = (agentId) => {
    if (dragMoved.current) return
    if (agentId === ATTENDANT.id) {
      const d = Math.hypot(position.current.x - ATTENDANT.x, position.current.z - ATTENDANT.z)
      if (d <= 3.4) onRequestAgent(agentId)
      else approach(agentId)
      return
    }
    const agent = AGENT_POSITIONS[agentId]
    if (!agent) return
    const d = Math.hypot(position.current.x - agent.x, position.current.z - agent.z)
    if (d <= 4.2) {
      onRequestAgent(agentId)
    } else {
      approach(agentId)
    }
  }

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    let ix = 0
    let iz = 0
    const k = keys.current
    if (k.w || k.arrowup) iz += 1
    if (k.s || k.arrowdown) iz -= 1
    if (k.d || k.arrowright) ix += 1
    if (k.a || k.arrowleft) ix -= 1

    if (joystick?.current) {
      ix += joystick.current.x
      iz += -joystick.current.y
    }
    const inputLen = Math.hypot(ix, iz)
    if (inputLen > 1) {
      ix /= inputLen
      iz /= inputLen
    }

    const forward = new THREE.Vector3(-Math.sin(yaw.current), 0, -Math.cos(yaw.current))
    const right = new THREE.Vector3(Math.cos(yaw.current), 0, -Math.sin(yaw.current))
    const velocity = new THREE.Vector3()

    if (inputLen > 0.08) {
      target.current = null
      velocity.addScaledVector(forward, iz).addScaledVector(right, ix)
    } else if (target.current) {
      const to = target.current.clone().sub(position.current)
      to.y = 0
      if (to.length() < 0.25) {
        target.current = null
      } else {
        velocity.copy(to.normalize())
      }
    }

    const isMoving = velocity.lengthSq() > 0.001
    if (isMoving) {
      velocity.normalize().multiplyScalar(SPEED * dt)
      position.current.add(velocity)
      const desired = Math.atan2(velocity.x, velocity.z)
      if (local.current) {
        local.current.rotation.y += shortestAngle(local.current.rotation.y, desired) * Math.min(1, dt * 12)
      }
    }

    // 边界与神龛碰撞：整座供桌与神像都不可穿过
    position.current.x = THREE.MathUtils.clamp(position.current.x, -11.5, 11.5)
    position.current.z = THREE.MathUtils.clamp(position.current.z, -10.5, 11.2)
    for (const agent of Object.values(AGENT_POSITIONS)) {
      const cx = agent.x
      const cz = -6.5
      const dx = position.current.x - cx
      const dz = position.current.z - cz
      const dist = Math.hypot(dx, dz)
      if (dist < 3.3 && dist > 0.001) {
        position.current.x = cx + (dx / dist) * 3.3
        position.current.z = cz + (dz / dist) * 3.3
      }
    }
    {
      const cx = ATTENDANT.x
      const cz = 4.9
      const dx = position.current.x - cx
      const dz = position.current.z - cz
      const dist = Math.hypot(dx, dz)
      if (dist < 1.75 && dist > 0.001) {
        position.current.x = cx + (dx / dist) * 1.75
        position.current.z = cz + (dz / dist) * 1.75
      }
    }
    {
      const dx = position.current.x
      const dz = position.current.z - 2
      const dist = Math.hypot(dx, dz)
      if (dist < 1.15 && dist > 0.001) {
        position.current.x = (dx / dist) * 1.15
        position.current.z = 2 + (dz / dist) * 1.15
      }
    }

    if (local.current) {
      local.current.position.set(position.current.x, 0, position.current.z)
    }
    if (isMoving !== moving) setMoving(isMoving)

    // 上报移动
    const now = state.clock.elapsedTime
    if (isMoving && now - lastSent.current > 0.08) {
      lastSent.current = now
      sendMove(position.current.x, position.current.z, local.current?.rotation.y || 0, true)
    } else if (!isMoving && lastPos.current.distanceTo(position.current) > 0.01) {
      lastPos.current.copy(position.current)
      sendMove(position.current.x, position.current.z, local.current?.rotation.y || 0, false)
    }
    if (isMoving) lastPos.current.copy(position.current)

    // 相机跟随
    const height = (narrow ? 6.8 : 5.4) + pitch.current
    const desiredCam = new THREE.Vector3(
      position.current.x + Math.sin(yaw.current) * distance.current,
      THREE.MathUtils.clamp(height, 2.2, 12),
      position.current.z + Math.cos(yaw.current) * distance.current,
    )
    desiredCam.x = THREE.MathUtils.clamp(desiredCam.x, -11.2, 11.2)
    desiredCam.z = Math.max(desiredCam.z, -10.8)
    camera.position.lerp(desiredCam, 1 - Math.exp(-7 * dt))
    camera.lookAt(position.current.x, 1.45, position.current.z)

    // 最近可交互对象
    let near = null
    let best = Infinity
    for (const agent of Object.values(AGENT_POSITIONS)) {
      const d = Math.hypot(position.current.x - agent.x, position.current.z - agent.z)
      if (d < best && d <= 4.2) {
        best = d
        near = agent.id
      }
    }
    {
      const d = Math.hypot(position.current.x - ATTENDANT.x, position.current.z - ATTENDANT.z)
      if (d < best && d <= 3.2) {
        near = ATTENDANT.id
      }
    }
    if (near !== nearRef.current) {
      nearRef.current = near
      onNearAgent(near)
    }
  })

  const selfName = user.name

  return (
    <>
      <fog attach="fog" args={['#0b0910', 34, 100]} />
      <Temple
        agents={agents}
        mine={mine}
        onFloorClick={(e) => {
          e.stopPropagation()
          if (dragMoved.current) return
          if (e.point && Math.abs(e.point.y) < 0.2) {
            target.current = new THREE.Vector3(
              THREE.MathUtils.clamp(e.point.x, -11.4, 11.4),
              0,
              THREE.MathUtils.clamp(e.point.z, -2.8, 11.1),
            )
          }
        }}
        onAgentClick={handleAgentClick}
      />

      <group ref={local}>
        <Avatar
          avatar={user.avatar}
          name={selfName}
          isSelf
          moving={moving}
          showName={false}
        />
      </group>

      {players
        .filter((p) => p.id !== user.id)
        .map((p) => (
          <RemotePlayer key={p.sid || p.id} player={p} />
        ))}
    </>
  )
}

export default function TempleScene(props) {
  return (
    <Canvas
      shadows={false}
      dpr={[1, 1.8]}
      camera={{ position: [0, 6.5, 20], fov: 48, near: 0.1, far: 200 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
        gl.outputColorSpace = THREE.SRGBColorSpace
      }}
    >
      <color attach="background" args={['#0b0910']} />
      <SceneContent {...props} />
    </Canvas>
  )
}
