import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'

export default function Avatar({
  avatar = {},
  name = '',
  isSelf = false,
  moving = false,
  showName = true,
  tagSuffix = '',
}) {
  const body = useRef()
  const leftArm = useRef()
  const rightArm = useRef()
  const robe = avatar.robe || '#8fb6d9'
  const skin = avatar.skin || '#f0c9a4'
  const hair = avatar.hair || '#1d1a22'
  const style = avatar.hairStyle ?? 0

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (body.current) {
      body.current.position.y = moving ? Math.abs(Math.sin(t * 9)) * 0.08 : Math.sin(t * 1.6) * 0.012
      body.current.rotation.z = moving ? Math.sin(t * 9) * 0.02 : 0
    }
    const swing = moving ? Math.sin(t * 9) * 0.55 : Math.sin(t * 1.6) * 0.05
    if (leftArm.current) leftArm.current.rotation.x = swing
    if (rightArm.current) rightArm.current.rotation.x = -swing
  })

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <circleGeometry args={[0.55, 24]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.35} depthWrite={false} />
      </mesh>

      {isSelf && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <ringGeometry args={[0.62, 0.7, 40]} />
          <meshBasicMaterial color="#e6b35c" transparent opacity={0.85} side={2} />
        </mesh>
      )}

      <group ref={body}>
        {/* 袍身 */}
        <mesh position={[0, 0.72, 0]} castShadow>
          <cylinderGeometry args={[0.32, 0.52, 1.08, 18]} />
          <meshStandardMaterial color={robe} roughness={0.85} metalness={0.05} />
        </mesh>
        <mesh position={[0, 0.28, 0]}>
          <cylinderGeometry args={[0.52, 0.58, 0.12, 18]} />
          <meshStandardMaterial color={robe} roughness={0.9} />
        </mesh>
        {/* 腰带 */}
        <mesh position={[0, 1.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.31, 0.035, 8, 20]} />
          <meshStandardMaterial color="#c9a24b" metalness={0.6} roughness={0.4} />
        </mesh>
        {/* 上身 */}
        <mesh position={[0, 1.38, 0]}>
          <capsuleGeometry args={[0.3, 0.34, 6, 16]} />
          <meshStandardMaterial color={robe} roughness={0.85} />
        </mesh>
        {/* 交领 */}
        <mesh position={[0, 1.46, 0.255]} rotation={[0.1, 0, 0]}>
          <boxGeometry args={[0.28, 0.36, 0.05]} />
          <meshStandardMaterial color="#f4efe4" roughness={0.9} />
        </mesh>
        {/* 手臂 */}
        <group ref={leftArm} position={[-0.34, 1.44, 0]}>
          <mesh position={[0, -0.3, 0]}>
            <capsuleGeometry args={[0.105, 0.5, 4, 10]} />
            <meshStandardMaterial color={robe} roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.62, 0]}>
            <sphereGeometry args={[0.095, 12, 12]} />
            <meshStandardMaterial color={skin} roughness={0.75} />
          </mesh>
        </group>
        <group ref={rightArm} position={[0.34, 1.44, 0]}>
          <mesh position={[0, -0.3, 0]}>
            <capsuleGeometry args={[0.105, 0.5, 4, 10]} />
            <meshStandardMaterial color={robe} roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.62, 0]}>
            <sphereGeometry args={[0.095, 12, 12]} />
            <meshStandardMaterial color={skin} roughness={0.75} />
          </mesh>
        </group>
        {/* 脖子与头 */}
        <mesh position={[0, 1.73, 0]}>
          <cylinderGeometry args={[0.09, 0.1, 0.12, 10]} />
          <meshStandardMaterial color={skin} roughness={0.75} />
        </mesh>
        <mesh position={[0, 1.98, 0]}>
          <sphereGeometry args={[0.265, 24, 24]} />
          <meshStandardMaterial color={skin} roughness={0.7} />
        </mesh>
        {/* 眼睛 */}
        <mesh position={[-0.095, 2.0, 0.235]}>
          <sphereGeometry args={[0.025, 8, 8]} />
          <meshBasicMaterial color="#241c1c" />
        </mesh>
        <mesh position={[0.095, 2.0, 0.235]}>
          <sphereGeometry args={[0.025, 8, 8]} />
          <meshBasicMaterial color="#241c1c" />
        </mesh>
        {/* 发式 */}
        <mesh position={[0, 2.08, -0.02]} scale={[1, 0.82, 1]}>
          <sphereGeometry args={[0.285, 20, 20]} />
          <meshStandardMaterial color={hair} roughness={0.9} />
        </mesh>
        {style === 0 && (
          <>
            <mesh position={[0, 2.3, -0.04]}>
              <sphereGeometry args={[0.12, 14, 14]} />
              <meshStandardMaterial color={hair} roughness={0.9} />
            </mesh>
            <mesh position={[0.02, 2.3, -0.04]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.012, 0.012, 0.36, 6]} />
              <meshStandardMaterial color="#c9a24b" metalness={0.7} roughness={0.35} />
            </mesh>
          </>
        )}
        {style === 1 && (
          <>
            <mesh position={[-0.24, 1.82, -0.05]}>
              <capsuleGeometry args={[0.09, 0.48, 4, 10]} />
              <meshStandardMaterial color={hair} roughness={0.9} />
            </mesh>
            <mesh position={[0.24, 1.82, -0.05]}>
              <capsuleGeometry args={[0.09, 0.48, 4, 10]} />
              <meshStandardMaterial color={hair} roughness={0.9} />
            </mesh>
          </>
        )}
        {style === 2 && (
          <>
            <mesh position={[0, 2.32, -0.03]}>
              <cylinderGeometry args={[0.1, 0.13, 0.16, 12]} />
              <meshStandardMaterial color={hair} roughness={0.9} />
            </mesh>
            <mesh position={[0, 2.42, -0.03]}>
              <sphereGeometry args={[0.07, 12, 12]} />
              <meshStandardMaterial color="#c9a24b" metalness={0.7} roughness={0.35} />
            </mesh>
          </>
        )}
      </group>

      {showName && (
        <Html position={[0, 2.72, 0]} center distanceFactor={13} zIndexRange={[20, 0]}>
          <div className={`avatar-tag${isSelf ? ' is-self' : ''}`}>
            {name}
            {isSelf && <span>你</span>}
            {tagSuffix && <em>{tagSuffix}</em>}
          </div>
        </Html>
      )}
    </group>
  )
}
