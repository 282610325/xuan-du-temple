import { useMemo, useRef } from 'react'
import { Html, Stars } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import Avatar from './Avatar.jsx'
import { AGENT_POSITIONS, ATTENDANT } from '../config.js'

const WOOD = '#5c2725'
const WOOD_DARK = '#3d1a1c'
const ROOF = '#20242e'
const ROOF_EDGE = '#3a3f4d'
const GOLD = '#b98a3c'
const STONE = '#3a342d'

let dotTexture = null
function getDotTexture() {
  if (dotTexture || typeof document === 'undefined') return dotTexture
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.55)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  dotTexture = new THREE.CanvasTexture(canvas)
  dotTexture.colorSpace = THREE.SRGBColorSpace
  return dotTexture
}

function Roof() {
  return (
    <group>
      {[
        { y: 8.1, r: 16.5, h: 2.6 },
        { y: 10.6, r: 12.6, h: 2.5 },
        { y: 12.9, r: 8.8, h: 2.4 },
      ].map((tier, i) => (
        <group key={i} position={[0, tier.y, -1]}>
          <mesh rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[tier.r, tier.h, 4]} />
            <meshStandardMaterial color={ROOF} roughness={0.8} metalness={0.15} />
          </mesh>
          <mesh rotation={[0, Math.PI / 4, 0]} position={[0, -tier.h / 2 + 0.06, 0]}>
            <cylinderGeometry args={[tier.r * 0.98, tier.r * 0.98, 0.16, 4]} />
            <meshStandardMaterial color={ROOF_EDGE} roughness={0.7} metalness={0.3} />
          </mesh>
          {[
            [tier.r / Math.SQRT2, 0, 0],
            [-tier.r / Math.SQRT2, 0, 0],
            [0, 0, tier.r / Math.SQRT2],
            [0, 0, -tier.r / Math.SQRT2],
          ].map(([x, , z], k) => (
            <mesh key={k} position={[x, -tier.h / 2 + 0.2, z]} rotation={[0, 0, x > 0 ? -0.35 : x < 0 ? 0.35 : 0]}>
              <boxGeometry args={[0.22, 1.2, 0.22]} />
              <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.4} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 14.5, -1]}>
        <sphereGeometry args={[0.5, 16, 16]} />
        <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, 15.4, -1]}>
        <coneGeometry args={[0.35, 1.1, 8]} />
        <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

function Pillars() {
  const xs = [-11.4, 11.4]
  const zs = [7, 1, -5, -11]
  return (
    <group>
      {xs.flatMap((x) =>
        zs.map((z) => (
          <group key={`${x}-${z}`} position={[x, 0, z]}>
            <mesh position={[0, 4.1, 0]}>
              <cylinderGeometry args={[0.42, 0.48, 8.2, 14]} />
              <meshStandardMaterial color={WOOD} roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.25, 0]}>
              <cylinderGeometry args={[0.62, 0.68, 0.5, 14]} />
              <meshStandardMaterial color={STONE} roughness={0.9} />
            </mesh>
            <mesh position={[0, 8.1, 0]}>
              <boxGeometry args={[1.1, 0.32, 1.1]} />
              <meshStandardMaterial color={GOLD} metalness={0.55} roughness={0.45} />
            </mesh>
          </group>
        )),
      )}
    </group>
  )
}

function Walls() {
  return (
    <group>
      <mesh position={[0, 4, -12.9]}>
        <boxGeometry args={[26, 8, 0.4]} />
        <meshStandardMaterial color="#3b3029" roughness={0.95} />
      </mesh>
      {[-12.9, 12.9].map((x) => (
        <group key={x} position={[x, 4, -1]}>
          <mesh>
            <boxGeometry args={[0.4, 8, 22]} />
            <meshStandardMaterial color="#3b3029" roughness={0.95} />
          </mesh>
        </group>
      ))}
      {[-8, -3, 3, 8].map((z) => (
        <group key={z}>
          <mesh position={[-12.55, 4.5, z]}>
            <boxGeometry args={[0.1, 3.4, 2.4]} />
            <meshStandardMaterial color="#1c1a1f" roughness={0.7} emissive="#2c2432" emissiveIntensity={0.25} />
          </mesh>
          <mesh position={[12.55, 4.5, z]}>
            <boxGeometry args={[0.1, 3.4, 2.4]} />
            <meshStandardMaterial color="#1c1a1f" roughness={0.7} emissive="#2c2432" emissiveIntensity={0.25} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 4.2, -12.62]}>
        <boxGeometry args={[7.2, 4.6, 0.12]} />
        <meshStandardMaterial color="#4a2020" roughness={0.7} />
      </mesh>
      <mesh position={[0, 6.6, -12.55]} rotation={[0, 0, 0]}>
        <torusGeometry args={[1.35, 0.12, 10, 48]} />
        <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.35} emissive={GOLD} emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[0, 6.6, -12.55]}>
        <circleGeometry args={[1.3, 48]} />
        <meshStandardMaterial color="#3a1618" roughness={0.8} emissive="#7a3c22" emissiveIntensity={0.35} />
      </mesh>
    </group>
  )
}

function Lantern({ position, color = '#ff8a5c' }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 1.1, 5]} />
        <meshStandardMaterial color="#3b2b20" />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.32, 16, 16]} />
        <meshStandardMaterial
          color="#a63a2b"
          emissive={color}
          emissiveIntensity={1.6}
          roughness={0.5}
        />
      </mesh>
      <mesh position={[0, -0.34, 0]}>
        <coneGeometry args={[0.1, 0.22, 8]} />
        <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  )
}

function Smoke() {
  const points = useRef()
  const seeds = useMemo(
    () =>
      Array.from({ length: 70 }, () => ({
        offset: Math.random() * 6,
        radius: Math.random() * 0.35,
        speed: 0.25 + Math.random() * 0.35,
        drift: Math.random() * Math.PI * 2,
      })),
    [],
  )

  useFrame((state) => {
    if (!points.current) return
    const t = state.clock.elapsedTime
    const attr = points.current.geometry.attributes.position
    seeds.forEach((s, i) => {
      const y = ((t * s.speed + s.offset) % 5.4) + 0.1
      const spread = 0.1 + y * 0.14
      attr.setXYZ(
        i,
        Math.cos(s.drift + t * 0.4) * s.radius * spread * 4,
        y,
        Math.sin(s.drift + t * 0.33) * s.radius * spread * 3,
      )
    })
    attr.needsUpdate = true
  })

  return (
    <points ref={points} position={[0, 1.45, 2]}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[new Float32Array(70 * 3), 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={getDotTexture()}
        size={0.18}
        color="#d8c7ad"
        transparent
        opacity={0.28}
        depthWrite={false}
        sizeAttenuation
        alphaTest={0.01}
      />
    </points>
  )
}

function Embers() {
  const points = useRef()
  const seeds = useMemo(
    () =>
      Array.from({ length: 60 }, () => ({
        x: (Math.random() - 0.5) * 30,
        z: (Math.random() - 0.5) * 26,
        offset: Math.random() * 8,
        speed: 0.1 + Math.random() * 0.25,
      })),
    [],
  )
  useFrame((state) => {
    if (!points.current) return
    const t = state.clock.elapsedTime
    const attr = points.current.geometry.attributes.position
    seeds.forEach((s, i) => {
      const y = ((t * s.speed + s.offset) % 9) + 0.3
      attr.setXYZ(i, s.x + Math.sin(t * 0.3 + s.offset) * 0.7, y, s.z)
    })
    attr.needsUpdate = true
  })
  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[new Float32Array(60 * 3), 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={getDotTexture()}
        size={0.09}
        color="#e6b35c"
        transparent
        opacity={0.6}
        depthWrite={false}
        alphaTest={0.01}
      />
    </points>
  )
}

function IncenseAltar() {
  return (
    <group position={[0, 0, 2]}>
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[0.75, 0.9, 0.7, 12]} />
        <meshStandardMaterial color="#3c2b25" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.78, 0]}>
        <cylinderGeometry args={[0.62, 0.4, 0.4, 16]} />
        <meshStandardMaterial color={GOLD} metalness={0.65} roughness={0.35} />
      </mesh>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * 0.62, 0.18, Math.sin(a) * 0.62]}>
            <cylinderGeometry args={[0.07, 0.09, 0.36, 8]} />
            <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.4} />
          </mesh>
        )
      })}
      {[0, 1, 2].map((i) => (
        <mesh key={`s${i}`} position={[(i - 1) * 0.16, 1.12, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.5, 5]} />
          <meshStandardMaterial color="#b98a3c" emissive="#ff7b2e" emissiveIntensity={0.8} />
        </mesh>
      ))}
      <pointLight color="#ff8a3c" intensity={16} distance={8} position={[0, 1.4, 0]} />
      <Smoke />
    </group>
  )
}

function Shrine({ agent, state, mine, onClick }) {
  const status = useMemo(() => {
    if (mine?.status === 'serving') return { text: '正在为你问卦', tone: 'serving' }
    if (mine?.status === 'queued') return { text: `你在第 ${mine.position} 位`, tone: 'mine' }
    if (state?.busy) return { text: `问卦中 · ${state.queueLength} 人等候`, tone: 'busy' }
    if (state?.queueLength) return { text: `${state.queueLength} 人等候`, tone: 'busy' }
    return { text: '可问卦', tone: 'idle' }
  }, [state, mine])

  return (
    <group>
      <group
        onClick={(e) => {
          e.stopPropagation()
          onClick(agent.id)
        }}
      >
        {/* 供桌 */}
        <mesh position={[agent.x, 0.55, -5.95]}>
          <boxGeometry args={[3.6, 1.1, 1.5]} />
          <meshStandardMaterial color={WOOD_DARK} roughness={0.85} />
        </mesh>
        <mesh position={[agent.x, 1.13, -5.95]}>
          <boxGeometry args={[3.9, 0.12, 1.75]} />
          <meshStandardMaterial color={GOLD} metalness={0.55} roughness={0.4} />
        </mesh>
        {/* 背后屏风 */}
        <mesh position={[agent.x, 2.1, -7.85]}>
          <boxGeometry args={[4.1, 3.4, 0.16]} />
          <meshStandardMaterial color="#2a2024" roughness={0.9} />
        </mesh>
        <mesh position={[agent.x, 2.2, -7.75]}>
          <torusGeometry args={[1.05, 0.06, 10, 40]} />
          <meshStandardMaterial
            color={agent.color}
            emissive={agent.color}
            emissiveIntensity={0.35}
            metalness={0.5}
            roughness={0.4}
          />
        </mesh>
        {/* 烛台 */}
        {[-1.35, 1.35].map((dx) => (
          <group key={dx} position={[agent.x + dx, 1.2, -5.95]}>
            <mesh>
              <cylinderGeometry args={[0.05, 0.08, 0.32, 8]} />
              <meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.24, 0]}>
              <sphereGeometry args={[0.07, 10, 10]} />
              <meshStandardMaterial color="#ffd28a" emissive="#ff9a3c" emissiveIntensity={2} />
            </mesh>
          </group>
        ))}
      </group>

      <group position={[agent.x, 0, agent.z]} rotation={[0, 0, 0]}>
        <mesh position={[0, 0.18, 0]}>
          <boxGeometry args={[2.3, 0.36, 1.5]} />
          <meshStandardMaterial color="#332d27" roughness={0.9} />
        </mesh>
        <group position={[0, 0.36, 0]} scale={1.04}>
          <Avatar
            avatar={{ robe: agent.color, skin: '#f0c9a4', hair: '#1d1a22', hairStyle: 0 }}
            name={agent.name}
            moving={false}
            showName={false}
          />
        </group>
      </group>

      <pointLight
        color={agent.accent}
        intensity={28}
        distance={12}
        position={[agent.x, 3.2, -6.5]}
      />
      <pointLight
        color={agent.accent}
        intensity={16}
        distance={9}
        position={[agent.x, 2.2, -4.6]}
      />
      <mesh position={[agent.x, 0.02, -6]}>
        <circleGeometry args={[2.2, 40]} />
        <meshBasicMaterial color={agent.color} transparent opacity={0.06} />
      </mesh>

      <Html position={[agent.x, 3.9, -7.4]} center distanceFactor={12} zIndexRange={[30, 0]}>
        <div className={`shrine-plaque ${status.tone}`}>
          <strong>{agent.name}</strong>
          <span>{agent.subtitle}</span>
          <em>{status.text}</em>
        </div>
      </Html>
    </group>
  )
}

function Attendant({ onClick }) {
  const x = ATTENDANT.x
  return (
    <group>
      <group
        onClick={(e) => {
          e.stopPropagation()
          onClick()
        }}
      >
        {/* 香案 */}
        <mesh position={[x, 0.5, 4.15]}>
          <boxGeometry args={[2.4, 1.0, 1.2]} />
          <meshStandardMaterial color={WOOD_DARK} roughness={0.85} />
        </mesh>
        <mesh position={[x, 1.04, 4.15]}>
          <boxGeometry args={[2.62, 0.1, 1.4]} />
          <meshStandardMaterial color={GOLD} metalness={0.55} roughness={0.4} />
        </mesh>
        {/* 香捆 */}
        {[-0.7, 0, 0.7].map((dx) => (
          <group key={dx} position={[x + dx, 1.4, 4.15]}>
            {[-0.06, -0.02, 0.02, 0.06].map((z, i) => (
              <mesh key={i} position={[0, i * 0.02, z]} rotation={[0.06, 0, 0]}>
                <cylinderGeometry args={[0.018, 0.018, 0.68, 5]} />
                <meshStandardMaterial color="#b97a4a" roughness={0.9} />
              </mesh>
            ))}
            <mesh position={[0, 0.34, 0]}>
              <sphereGeometry args={[0.035, 8, 8]} />
              <meshStandardMaterial color="#ffb35e" emissive="#ff7b2e" emissiveIntensity={1.2} />
            </mesh>
          </group>
        ))}
        {/* 铜炉 */}
        <mesh position={[x - 0.92, 1.14, 3.78]}>
          <cylinderGeometry args={[0.22, 0.16, 0.2, 14]} />
          <meshStandardMaterial color="#6b4a2b" metalness={0.5} roughness={0.5} />
        </mesh>
        <mesh position={[x - 0.92, 1.36, 3.78]}>
          <sphereGeometry args={[0.035, 8, 8]} />
          <meshStandardMaterial color="#ffcf8a" emissive="#ff8a3c" emissiveIntensity={1.6} />
        </mesh>

        {/* 小道童 */}
        <mesh position={[x - 1.72, 0.17, 4.75]}>
          <boxGeometry args={[1.2, 0.34, 1.0]} />
          <meshStandardMaterial color="#3a3029" roughness={0.9} />
        </mesh>
        <group position={[x - 1.72, 0.34, 4.75]}>
          <group scale={0.66}>
            <Avatar
              avatar={{
                robe: ATTENDANT.color,
                skin: '#f0c9a4',
                hair: '#1d1a22',
                hairStyle: 1,
              }}
              name={ATTENDANT.name}
              moving={false}
              showName={false}
            />
          </group>
        </group>
      </group>

      <Html position={[x, 2.15, 5.65]} center distanceFactor={11} zIndexRange={[30, 0]}>
        <div className="attendant-plaque">
          <strong>添香火</strong>
          <span>小道童 · 一元一根</span>
        </div>
      </Html>

      <pointLight color={ATTENDANT.accent} intensity={16} distance={9} position={[x, 2.2, 4.6]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.035, 4.9]}>
        <ringGeometry args={[1.25, 1.32, 40]} />
        <meshBasicMaterial color={ATTENDANT.accent} transparent opacity={0.35} side={2} />
      </mesh>
    </group>
  )
}

function Backdrop() {  return (
    <mesh>
      <sphereGeometry args={[130, 32, 24]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={{
          top: { value: new THREE.Color('#05060d') },
          horizon: { value: new THREE.Color('#2a1d2b') },
          bottom: { value: new THREE.Color('#08070b') },
        }}
        vertexShader={`
          varying vec3 vWorld;
          void main(){
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
          }
        `}
        fragmentShader={`
          uniform vec3 top;
          uniform vec3 horizon;
          uniform vec3 bottom;
          varying vec3 vWorld;
          void main(){
            float h = normalize(vWorld).y;
            vec3 col = h > 0.0
              ? mix(horizon, top, smoothstep(0.0, 0.55, h))
              : mix(horizon, bottom, smoothstep(0.0, -0.4, h));
            float glow = pow(max(0.0, 1.0 - abs(h)), 8.0);
            col += vec3(0.12, 0.06, 0.03) * glow;
            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  )
}

export default function Temple({ agents, mine, onFloorClick, onAgentClick }) {
  return (
    <group>
      <Backdrop />
      <Stars radius={110} depth={40} count={700} factor={2.6} saturation={0} fade speed={0.4} />
      <mesh position={[26, 34, -52]}>
        <sphereGeometry args={[3.4, 24, 24]} />
        <meshBasicMaterial color="#f4e6c8" />
      </mesh>
      <mesh position={[26, 34, -52]} scale={2.4}>
        <sphereGeometry args={[3.4, 24, 24]} />
        <meshBasicMaterial color="#c9b48a" transparent opacity={0.12} />
      </mesh>

      {/* 地面 */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[70, 64]} />
        <meshStandardMaterial color="#0e0d12" roughness={1} />
      </mesh>
      <mesh position={[0, -0.3, -1]}>
        <boxGeometry args={[30, 0.6, 26]} />
        <meshStandardMaterial color="#3a332b" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.011, -1]}>
        <planeGeometry args={[28, 24]} />
        <meshStandardMaterial color="#4a4237" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 1]}>
        <planeGeometry args={[3.2, 21]} />
        <meshStandardMaterial color="#4a2022" roughness={0.95} />
      </mesh>
      {/* 前庭 */}
      <mesh position={[0, -0.12, 17]}>
        <boxGeometry args={[26, 0.3, 11]} />
        <meshStandardMaterial color="#4c4235" emissive="#241a10" emissiveIntensity={0.55} roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 17]}>
        <planeGeometry args={[25.4, 10.4]} />
        <meshStandardMaterial color="#574a3a" emissive="#2b2014" emissiveIntensity={0.5} roughness={0.92} />
      </mesh>
      {/* 台阶 */}
      {[
        [18, 0.18, 21.8],
        [20, 0.36, 22.7],
        [22, 0.54, 23.6],
      ].map(([w, h, z], i) => (
        <mesh key={i} position={[0, h / 2 - 0.1, z]}>
          <boxGeometry args={[w, h, 1.1]} />
          <meshStandardMaterial color="#332d26" roughness={0.95} />
        </mesh>
      ))}
      {/* 中央暗纹 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, -1]}>
        <ringGeometry args={[5.4, 5.55, 64]} />
        <meshBasicMaterial color="#8a6a35" transparent opacity={0.35} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, -1]}>
        <ringGeometry args={[2.1, 2.2, 48]} />
        <meshBasicMaterial color="#8a6a35" transparent opacity={0.25} />
      </mesh>

      {/* 点击地面移动 */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.04, 2]}
        onClick={onFloorClick}
      >
        <planeGeometry args={[26, 23]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <Walls />
      <Pillars />
      <Roof />
      <IncenseAltar />
      <Embers />

      <Lantern position={[-9.5, 5.4, 4.2]} />
      <Lantern position={[9.5, 5.4, 4.2]} />
      <Lantern position={[-9.5, 5.4, -3.6]} />
      <Lantern position={[9.5, 5.4, -3.6]} />
      <Lantern position={[-8.5, 4.2, 16.5]} />
      <Lantern position={[8.5, 4.2, 16.5]} />
      <pointLight color="#ffb066" intensity={26} distance={20} position={[0, 5.5, 16]} />
      <pointLight color="#ffb066" intensity={20} distance={15} position={[-7, 4.5, 4]} />
      <pointLight color="#ffb066" intensity={20} distance={15} position={[7, 4.5, 4]} />

      {/* 匾额 */}
      <Html position={[0, 7.4, -12.35]} center distanceFactor={13} zIndexRange={[30, 0]}>
        <div className="temple-plaque">玄都观</div>
      </Html>

      {Object.values(AGENT_POSITIONS).map((agent) => (
        <Shrine
          key={agent.id}
          agent={agent}
          state={agents[agent.id]}
          mine={mine[agent.id]}
          onClick={onAgentClick}
        />
      ))}

      <Attendant onClick={() => onAgentClick(ATTENDANT.id)} />

      <ambientLight intensity={0.52} color="#c3cfee" />
      <hemisphereLight args={['#46527a', '#2b201b', 0.85]} />
      <directionalLight position={[14, 22, 10]} intensity={1.4} color="#b7c9f2" />
      <directionalLight position={[-12, 10, 6]} intensity={0.55} color="#ffb474" />
    </group>
  )
}
