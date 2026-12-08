import { useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import Avatar from './Avatar.jsx'
import { createProfile } from '../api.js'

const ROBES = ['#7d9fc7', '#a45b5b', '#6f8f6b', '#b08a4f', '#8b7aa8', '#d8d2c4']
const SKINS = ['#f0c9a4', '#e3b48c', '#c98d63']
const HAIRS = ['#1d1a22', '#3a2a20', '#6d5545', '#b9b3a8']

const STEPS = ['校验出生时辰…', '排布紫微十二宫…', '起本命四化…', '归档命理档案…', '点亮神殿灯烛…']

export default function JoinGate({ onDone }) {
  const [form, setForm] = useState({
    name: '',
    gender: '男',
    calendar: 'solar',
    birthDate: '1995-01-01',
    birthTime: '12:00',
    isLeapMonth: false,
    birthPlace: '',
    avatar: { robe: ROBES[0], skin: SKINS[0], hair: HAIRS[0], hairStyle: 0 },
  })
  const [submitting, setSubmitting] = useState(false)
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!submitting) return undefined
    const timer = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 1100)
    return () => clearInterval(timer)
  }, [submitting])

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const setAvatar = (key, value) =>
    setForm((f) => ({ ...f, avatar: { ...f.avatar, [key]: value } }))

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!form.name.trim()) return setError('请先留下姓名')
    if (!form.birthDate) return setError('请选择出生日期')
    if (!form.birthTime) return setError('请填写精确到分钟的出生时间')
    setSubmitting(true)
    setStep(0)
    try {
      const data = await createProfile({
        name: form.name.trim(),
        gender: form.gender,
        calendar: form.calendar,
        birthDate: form.birthDate,
        birthTime: form.birthTime,
        isLeapMonth: form.calendar === 'lunar' ? form.isLeapMonth : false,
        birthPlace: form.birthPlace.trim(),
        avatar: form.avatar,
      })
      onDone(data.user, data.llm)
    } catch (err) {
      setError(err.message)
      setSubmitting(false)
    }
  }

  return (
    <div className="gate">
      <div className="gate-glow" />
      <div className="gate-inner">
        <section className="gate-story">
          <div className="brand-seal">玄</div>
          <p className="eyebrow">XUAN DU TEMPLE · 三维问道</p>
          <h1>
            玄都观
            <span>夜半开山门，灯下问前程</span>
          </h1>
          <p className="gate-lead">
            一座建在浏览器里的三维神庙。你带着自己的生辰走进来，殿中两位值事灵官各守一盘：
            一位看地形与天气，断眼下这一局；一位看结构、节奏与窗口，指未来十年的路。
          </p>

          <div className="agent-cards">
            <article>
              <div className="agent-mark gold">地</div>
              <div>
                <h3>地天盘 <small>问事 · 断当下</small></h3>
                <p>紫微定地形，梅花看天气。适合一个具体决定：接不接、做不做、走不走。</p>
              </div>
            </article>
            <article>
              <div className="agent-mark jade">前</div>
              <div>
                <h3>前程盘 <small>问路 · 看十年</small></h3>
                <p>六宫定可行域，大限定节奏，流年定窗口。适合还没有选项、想问方向的时候。</p>
              </div>
            </article>
          </div>

          <p className="gate-fine">
            排盘由本机紫微引擎完成，占卜内容仅供自我参照，不构成医疗、法律或投资建议。
          </p>
        </section>

        <form className="gate-form" onSubmit={submit}>
          <div className="form-head">
            <h2>入殿登记</h2>
            <p>姓名与出生时间只用于本机排盘，不做他用。</p>
          </div>

          <div className="form-body">
            <div className="form-fields">
              <label className="field">
                <span>姓名</span>
                <input
                  value={form.name}
                  maxLength={20}
                  placeholder="你在殿中的名字"
                  onChange={(e) => set('name', e.target.value)}
                />
              </label>

              <div className="field-row">
                <label className="field">
                  <span>性别 <i>排盘需要</i></span>
                  <div className="segmented">
                    {['男', '女'].map((g) => (
                      <button
                        type="button"
                        key={g}
                        className={form.gender === g ? 'on' : ''}
                        onClick={() => set('gender', g)}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </label>
                <label className="field">
                  <span>历法</span>
                  <div className="segmented">
                    {[
                      ['solar', '公历'],
                      ['lunar', '农历'],
                    ].map(([key, label]) => (
                      <button
                        type="button"
                        key={key}
                        className={form.calendar === key ? 'on' : ''}
                        onClick={() => set('calendar', key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </label>
              </div>

              <label className="field">
                <span>出生日期</span>
                <input
                  type="date"
                  value={form.birthDate}
                  min="1901-01-01"
                  max="2099-12-31"
                  onChange={(e) => set('birthDate', e.target.value)}
                />
              </label>

              {form.calendar === 'lunar' && (
                <label className="checkline">
                  <input
                    type="checkbox"
                    checked={form.isLeapMonth}
                    onChange={(e) => set('isLeapMonth', e.target.checked)}
                  />
                  这一年该月是闰月
                </label>
              )}

              <div className="field-row">
                <label className="field">
                  <span>出生时间 <i>精确到分钟 · 北京时间</i></span>
                  <input
                    type="time"
                    value={form.birthTime}
                    onChange={(e) => set('birthTime', e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>出生地 <i>选填</i></span>
                  <input
                    value={form.birthPlace}
                    maxLength={60}
                    placeholder="如 浙江杭州"
                    onChange={(e) => set('birthPlace', e.target.value)}
                  />
                </label>
              </div>

              <div className="field">
                <span>衣色</span>
                <div className="swatches">
                  {ROBES.map((color) => (
                    <button
                      type="button"
                      key={color}
                      style={{ background: color }}
                      className={form.avatar.robe === color ? 'on' : ''}
                      onClick={() => setAvatar('robe', color)}
                      aria-label={`衣色 ${color}`}
                    />
                  ))}
                </div>
              </div>

              <div className="field-row slim">
                <div className="field">
                  <span>肤色</span>
                  <div className="swatches small">
                    {SKINS.map((color) => (
                      <button
                        type="button"
                        key={color}
                        style={{ background: color }}
                        className={form.avatar.skin === color ? 'on' : ''}
                        onClick={() => setAvatar('skin', color)}
                        aria-label={`肤色 ${color}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span>发式</span>
                  <div className="segmented mini">
                    {['髻', '垂发', '冠'].map((label, index) => (
                      <button
                        type="button"
                        key={label}
                        className={form.avatar.hairStyle === index ? 'on' : ''}
                        onClick={() => setAvatar('hairStyle', index)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <aside className="avatar-stage">
              <Canvas
                camera={{ position: [0, 1.15, 3.4], fov: 38 }}
                dpr={[1, 1.6]}
                gl={{ antialias: true, alpha: true }}
              >
                <ambientLight intensity={1.1} />
                <directionalLight position={[2, 4, 3]} intensity={1.6} color="#ffe6c2" />
                <directionalLight position={[-3, 2, -2]} intensity={0.7} color="#7c9bc7" />
                <group position={[0, -1.05, 0]}>
                  <Avatar avatar={form.avatar} moving={false} showName={false} />
                </group>
                <OrbitControls
                  enablePan={false}
                  enableZoom={false}
                  autoRotate
                  autoRotateSpeed={1.4}
                  target={[0, 0.15, 0]}
                  minPolarAngle={Math.PI / 3.2}
                  maxPolarAngle={Math.PI / 2.1}
                />
              </Canvas>
              <div className="stage-base" />
              <span className="stage-hint">拖拽查看你的形象</span>
            </aside>
          </div>

          {error && <div className="form-error">{error}</div>}

          <button className="enter-btn" disabled={submitting} type="submit">
            {submitting ? <span className="spinner" /> : null}
            {submitting ? STEPS[step] : '踏上石阶，入殿'}
          </button>
          <p className="form-foot">进入后可用 WASD / 方向键行走，走到灵官面前按 E 问卦。</p>
        </form>
      </div>

      {submitting && <div className="gate-loading">{STEPS[step]}</div>}
    </div>
  )
}
