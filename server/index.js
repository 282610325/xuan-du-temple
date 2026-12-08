import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import crypto from 'node:crypto'
import express from 'express'
import { Server } from 'socket.io'
import {
  createUser,
  getUser,
  updateUser,
  dataPath,
  saveReading,
  getReading,
  listReadings,
  saveOrder,
  getOrder,
} from './store.js'
import {
  paymentStatus,
  createPayment,
  queryPayment,
  makeQrImage,
  verifyAlipayNotify,
  verifyWechatNotify,
  mockEnabled,
  alipayReady,
  wechatReady,
  INCENSE_PRICE_FEN,
} from './payments.js'
import {
  AGENTS,
  buildMessages,
  buildDemoReading,
  splitReading,
} from './prompts.js'
import {
  buildChart,
  qianchengDigest,
  summarizeChart,
  castMeihua,
  engineAvailable,
  todayShanghai,
} from './engine.js'
import { llmEnabled, llmInfo, streamLLM } from './llm.js'

const PORT = Number(process.env.PORT || 8787)
const app = express()
const server = http.createServer(app)
const io = new Server(server, { cors: { origin: true }, maxHttpBufferSize: 1e6 })

app.use(
  express.json({
    limit: '128kb',
    verify: (req, _res, buf) => {
      req.rawBody = buf
    },
  }),
)
app.use(
  express.urlencoded({
    extended: false,
    limit: '128kb',
    verify: (req, _res, buf) => {
      req.rawBody = buf
    },
  }),
)

const SPAWN = { x: 0, z: 9, ry: Math.PI }
const BOUNDS = { minX: -20, maxX: 20, minZ: -18, maxZ: 17 }

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0))
}

function publicUser(user) {
  if (!user) return null
  return {
    id: user.id,
    name: user.name,
    gender: user.gender,
    calendar: user.calendar,
    birthDate: user.birthDate,
    birthDateSolar: user.birthDateSolar,
    birthTime: user.birthTime,
    isLeapMonth: user.isLeapMonth,
    avatar: user.avatar,
    incense: user.incense || 0,
    createdAt: user.createdAt,
    chartReady: Boolean(user.chartPath),
  }
}

function publicReading(reading) {
  if (!reading) return null
  return {
    id: reading.id,
    name: reading.name,
    agent: reading.agent,
    agentName: AGENTS[reading.agent]?.name || reading.agent,
    question: reading.question,
    summary: reading.summary,
    report: reading.report,
    followups: reading.followups || [],
    hexagram: reading.hexagram
      ? {
          ben: reading.hexagram.ben,
          hu: reading.hexagram.hu,
          zhi: reading.hexagram.zhi,
          movingName: reading.hexagram.movingName,
          body: reading.hexagram.body,
          use: reading.hexagram.use,
          relation: reading.hexagram.relation,
          castAt: reading.hexagram.castAt,
          method: reading.hexagram.method,
        }
      : null,
    status: reading.status,
    demo: Boolean(reading.demo),
    createdAt: reading.createdAt,
    finishedAt: reading.finishedAt || null,
  }
}

function validateProfile(body) {
  const name = String(body.name || '').trim()
  if (!name || name.length > 20) throw new Error('请填写 1-20 字的姓名')
  const gender = body.gender === '女' ? '女' : body.gender === '男' ? '男' : null
  if (!gender) throw new Error('请选择性别（排盘需要）')
  const calendar = body.calendar === 'lunar' ? 'lunar' : 'solar'
  const birthDate = String(body.birthDate || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) throw new Error('出生日期格式应为 YYYY-MM-DD')
  const year = Number(birthDate.slice(0, 4))
  if (year < 1901 || year > 2099) throw new Error('出生年份需在 1901—2099 之间')
  const birthTime = String(body.birthTime || '').trim()
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(birthTime)) throw new Error('出生时间需精确到分钟，例如 09:30')
  const birthPlace = String(body.birthPlace || '').trim().slice(0, 60)
  const robe = /^#[0-9a-fA-F]{6}$/.test(body.avatar?.robe || '') ? body.avatar.robe : '#8fb6d9'
  const skin = /^#[0-9a-fA-F]{6}$/.test(body.avatar?.skin || '') ? body.avatar.skin : '#f0c9a4'
  const hair = /^#[0-9a-fA-F]{6}$/.test(body.avatar?.hair || '') ? body.avatar.hair : '#1d1a22'
  const hairStyle = [0, 1, 2].includes(Number(body.avatar?.hairStyle)) ? Number(body.avatar.hairStyle) : 0
  return {
    name,
    gender,
    calendar,
    birthDate,
    birthTime,
    isLeapMonth: calendar === 'lunar' ? Boolean(body.isLeapMonth) : false,
    birthPlace,
    avatar: { robe, skin, hair, hairStyle },
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    llm: llmInfo,
    engine: engineAvailable(),
    online: new Set([...players.values()].map((p) => p.uid)).size,
    agents: agentSummary(),
  })
})

app.post('/api/profiles', async (req, res) => {
  try {
    if (!engineAvailable()) {
      throw new Error('本机命理引擎不可用，请检查 ENGINE_ROOT 配置')
    }
    const profile = validateProfile(req.body || {})
    const id = crypto.randomUUID()

    let built
    try {
      built = await buildChart(profile, id)
    } catch (err) {
      throw new Error(`排盘失败：${err.message}`)
    }

    let digest = ''
    try {
      digest = await qianchengDigest(built.chartPath)
    } catch {
      digest = ''
    }

    const user = createUser(
      {
        ...profile,
        birthDateSolar: built.birthDateSolar,
        chartPath: built.chartPath,
        chartSha: built.sha256,
        chartSummary: summarizeChart(built.chart),
        digest,
        analysisDate: todayShanghai(),
        chartBuiltAt: new Date().toISOString(),
      },
      id,
    )

    res.json({ user: publicUser(user), llm: llmInfo })
  } catch (err) {
    res.status(400).json({ error: err.message || '建档失败' })
  }
})

app.get('/api/users/:uid', (req, res) => {
  const user = getUser(req.params.uid)
  if (!user) return res.status(404).json({ error: '找不到这位访客' })
  res.json({ user: publicUser(user), readings: listReadings(user.id), llm: llmInfo })
})

app.get('/api/readings/:id', (req, res) => {
  const reading = getReading(req.params.id)
  if (!reading || !reading.question) return res.status(404).json({ error: '找不到这封卦书' })
  res.json({ reading: publicReading(reading) })
})

/* ------------------------------ 香火与支付 ------------------------------ */

const orderQuerying = new Set()
const orderLastQuery = new Map()
const lastOrderAt = new Map()

function publicOrder(order) {
  if (!order) return null
  return {
    id: order.id,
    provider: order.provider,
    count: order.count,
    amountFen: order.amountFen,
    status: order.status,
    mode: order.mode,
    mock: order.mode === 'mock',
    qrImage: order.status === 'pending' ? order.qrImage || null : null,
    error: order.error || null,
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
    paidAt: order.paidAt || null,
  }
}

/** 只有服务端确认支付成功后才会调用；同步写入，避免重复加香。 */
function settleOrder(order, info = {}) {
  if (!order) return null
  const current = getOrder(order.id) || order
  if (current.status === 'paid') return current
  if (current.status === 'failed') return current

  if (current.mode !== 'mock') {
    if (!Number.isFinite(info.amountFen) || info.amountFen !== current.amountFen) {
      const failed = {
        ...current,
        status: 'failed',
        error: `amount_mismatch:${info.amountFen}`,
      }
      saveOrder(failed)
      console.error(`[payment] 订单 ${current.id} 金额不匹配，拒绝入账`)
      return failed
    }
  }

  const user = getUser(current.uid)
  if (!user) {
    const failed = { ...current, status: 'failed', error: 'user_missing' }
    saveOrder(failed)
    return failed
  }

  const incense = (user.incense || 0) + current.count
  updateUser(current.uid, { incense })
  const paid = {
    ...current,
    status: 'paid',
    paidAt: new Date().toISOString(),
    transactionId: info.transactionId || current.transactionId || null,
    error: null,
  }
  saveOrder(paid)
  io.to(`u:${current.uid}`).emit('incense:update', {
    incense,
    added: current.count,
    orderId: current.id,
  })
  console.log(`[payment] 订单 ${current.id} 已入账：香火 +${current.count}`)
  return paid
}

/** 轮询时主动查单，避免依赖公网回调。 */
async function refreshOrder(order) {
  if (!order || order.status !== 'pending' || order.mode === 'mock') return order
  if (orderQuerying.has(order.id)) return order
  const last = orderLastQuery.get(order.id) || 0
  if (Date.now() - last < 1500) return order

  orderQuerying.add(order.id)
  orderLastQuery.set(order.id, Date.now())
  try {
    const result = await queryPayment(order)
    if (result?.paid) return settleOrder(order, result)
    if (Date.now() > new Date(order.expiresAt).getTime()) {
      const expired = { ...order, status: 'expired' }
      saveOrder(expired)
      return expired
    }
    const checked = { ...order, lastCheckedAt: new Date().toISOString() }
    saveOrder(checked)
    return checked
  } catch (err) {
    const checked = {
      ...order,
      lastCheckedAt: new Date().toISOString(),
      lastQueryError: String(err.message || err).slice(0, 200),
    }
    saveOrder(checked)
    return checked
  } finally {
    orderQuerying.delete(order.id)
  }
}

app.get('/api/payments/status', (_req, res) => {
  res.json(paymentStatus())
})

app.post('/api/orders', async (req, res) => {
  try {
    const { uid, provider } = req.body || {}
    const user = getUser(uid)
    if (!user) return res.status(404).json({ error: '找不到这位访客' })

    const count = Number(req.body?.count)
    if (!Number.isSafeInteger(count) || count <= 0 || count > 99999) {
      return res.status(400).json({ error: '香火数量需为大于 0 的整数' })
    }
    if (!['alipay', 'wechat', 'mock'].includes(provider)) {
      return res.status(400).json({ error: '请选择支付方式' })
    }
    if (provider === 'mock' && !mockEnabled) {
      return res.status(400).json({ error: '当前未开启测试支付' })
    }
    if (provider === 'alipay' && !alipayReady) {
      return res.status(400).json({ error: '支付宝商户参数尚未配置' })
    }
    if (provider === 'wechat' && !wechatReady) {
      return res.status(400).json({ error: '微信支付商户参数尚未配置' })
    }

    const last = lastOrderAt.get(uid) || 0
    if (Date.now() - last < 1200) {
      return res.status(429).json({ error: '刚刚生成过订单，请稍候再试' })
    }
    lastOrderAt.set(uid, Date.now())

    const order = {
      id: `XT${crypto.randomBytes(15).toString('hex')}`,
      uid,
      provider,
      count,
      amountFen: count * INCENSE_PRICE_FEN,
      status: 'pending',
      mode: provider === 'mock' ? 'mock' : 'real',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    }

    try {
      const payment = await createPayment(order)
      if (payment.qrCode) {
        order.qrCode = payment.qrCode
        order.qrImage = await makeQrImage(payment.qrCode)
      }
      saveOrder(order)
      return res.json({ order: publicOrder(order), payment: paymentStatus() })
    } catch (err) {
      const failed = {
        ...order,
        status: 'failed',
        error: String(err.message || err).slice(0, 200),
      }
      saveOrder(failed)
      return res.status(502).json({
        error: `下单失败：${String(err.message || err).slice(0, 160)}`,
      })
    }
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) })
  }
})

app.get('/api/orders/:id', async (req, res) => {
  try {
    const order = getOrder(req.params.id)
    if (!order) return res.status(404).json({ error: '找不到这笔香火订单' })
    if (req.query.uid !== order.uid) return res.status(403).json({ error: '无权查看这笔订单' })

    let current = order
    if (current.status === 'pending') {
      if (Date.now() > new Date(current.expiresAt).getTime()) {
        current = { ...current, status: 'expired' }
        saveOrder(current)
      } else {
        current = await refreshOrder(current)
      }
    }
    const user = getUser(current.uid)
    res.json({
      order: publicOrder(current),
      incense: user?.incense || 0,
      payment: paymentStatus(),
    })
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) })
  }
})

app.post('/api/orders/:id/mock-pay', (req, res) => {
  try {
    if (!mockEnabled) return res.status(403).json({ error: '当前未开启测试支付' })
    const order = getOrder(req.params.id)
    if (!order) return res.status(404).json({ error: '找不到这笔香火订单' })
    if (req.body?.uid !== order.uid) return res.status(403).json({ error: '无权操作这笔订单' })
    if (order.mode !== 'mock') return res.status(403).json({ error: '这不是测试订单' })
    if (order.status === 'paid') {
      const user = getUser(order.uid)
      return res.json({ order: publicOrder(order), incense: user?.incense || 0 })
    }
    if (order.status === 'expired' || Date.now() > new Date(order.expiresAt).getTime()) {
      return res.status(400).json({ error: '订单已过期，请重新生成' })
    }
    const paid = settleOrder(order, {
      amountFen: order.amountFen,
      transactionId: `MOCK-${Date.now()}`,
    })
    const user = getUser(paid.uid)
    res.json({ order: publicOrder(paid), incense: user?.incense || 0 })
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) })
  }
})

app.post('/api/payments/alipay/notify', (req, res) => {
  try {
    const info = verifyAlipayNotify(req.body)
    if (!info) return res.status(400).type('text/plain').send('failure')
    const order = getOrder(info.outTradeNo)
    if (order) settleOrder(order, info)
    res.type('text/plain').send('success')
  } catch (err) {
    console.error('[alipay notify]', err.message)
    res.status(500).type('text/plain').send('failure')
  }
})

app.post('/api/payments/wechat/notify', (req, res) => {
  try {
    const rawBody = req.rawBody?.toString('utf8') || JSON.stringify(req.body || {})
    const info = verifyWechatNotify({ headers: req.headers, rawBody })
    if (!info) return res.status(401).json({ code: 'FAIL', message: '验签失败' })
    if (!info.ignored) {
      const order = getOrder(info.outTradeNo)
      if (order) settleOrder(order, info)
    }
    res.json({ code: 'SUCCESS', message: '成功' })
  } catch (err) {
    console.error('[wechat notify]', err.message)
    res.status(500).json({ code: 'FAIL', message: err.message })
  }
})

/* ------------------------------ 实时场景 ------------------------------ */

const players = new Map() // socket.id -> player
const chartCache = new Map()
const agents = {
  ditian: { id: 'ditian', queue: [], active: null, timer: null },
  qiancheng: { id: 'qiancheng', queue: [], active: null, timer: null },
}

function nameOf(uid) {
  return getUser(uid)?.name || '访客'
}

function uidConnected(uid) {
  for (const p of players.values()) if (p.uid === uid) return true
  return false
}

function agentSummary() {
  const out = {}
  for (const [id, a] of Object.entries(agents)) {
    out[id] = {
      id,
      name: AGENTS[id].name,
      subtitle: AGENTS[id].subtitle,
      color: AGENTS[id].color,
      queueLength: a.queue.length,
      busy: Boolean(a.active),
      activeName: a.active ? nameOf(a.active.uid) : null,
    }
  }
  return out
}

function emitAgentState() {
  io.emit('agents:state', agentSummary())
  const all = agentSummary()
  for (const uid of new Set([...players.values()].map((p) => p.uid))) {
    const mine = {}
    for (const [id, a] of Object.entries(agents)) {
      const index = a.queue.indexOf(uid)
      if (a.active?.uid === uid) mine[id] = { status: 'serving' }
      else if (index !== -1) mine[id] = { status: 'queued', position: index + 1 }
    }
    io.to(`u:${uid}`).emit('queue:mine', { mine, agents: all })
  }
}

function clearActive(agentId) {
  const a = agents[agentId]
  if (a.timer) clearTimeout(a.timer)
  if (a.active?.idleTimer) clearTimeout(a.active.idleTimer)
  if (a.active?.disconnectTimer) clearTimeout(a.active.disconnectTimer)
  a.timer = null
  if (a.active?.abort) a.active.abort.abort()
  a.active = null
}

function endReading(agentId, reason = 'finished') {
  const a = agents[agentId]
  if (!a.active) return
  const reading = getReading(a.active.readingId)
  if (reading) {
    reading.status = reading.status === 'done' ? 'done' : reason === 'abandoned' ? 'abandoned' : 'closed'
    reading.finishedAt = new Date().toISOString()
    saveReading(reading)
    io.to(`u:${reading.uid}`).emit('reading:ended', { reading: publicReading(reading), reason })
  }
  clearActive(agentId)
  emitAgentState()
  promote(agentId)
}

function promote(agentId) {
  const a = agents[agentId]
  if (a.active) return
  while (a.queue.length) {
    const uid = a.queue.shift()
    if (!uidConnected(uid)) continue
    const user = getUser(uid)
    if (!user) continue
    const reading = {
      id: crypto.randomUUID(),
      uid,
      name: user.name,
      agent: agentId,
      question: '',
      summary: '',
      report: '',
      followups: [],
      llmHistory: [],
      hexagram: null,
      status: 'open',
      createdAt: new Date().toISOString(),
    }
    saveReading(reading)
    a.active = {
      readingId: reading.id,
      uid,
      startedAt: Date.now(),
      busy: false,
      abort: null,
      disconnectTimer: null,
    }
    a.timer = setTimeout(() => endReading(agentId, 'timeout'), 4 * 60 * 1000)
    io.to(`u:${uid}`).emit('reading:ready', {
      reading: publicReading(reading),
      agent: AGENTS[agentId],
    })
    break
  }
  emitAgentState()
}

function joinQueue(uid, agentId) {
  if (!AGENTS[agentId]) throw new Error('没有这个值事')
  for (const a of Object.values(agents)) {
    if (a.active?.uid === uid) throw new Error('你正在另一处问卦，请先结束')
    if (a.queue.includes(uid)) a.queue = a.queue.filter((x) => x !== uid)
  }
  const a = agents[agentId]
  a.queue.push(uid)
  emitAgentState()
  promote(agentId)
}

function leaveQueue(uid, agentId) {
  const a = agents[agentId]
  if (!a) return
  a.queue = a.queue.filter((x) => x !== uid)
  if (a.active?.uid === uid) {
    endReading(agentId, 'abandoned')
  } else {
    emitAgentState()
  }
}

function findActiveByUid(uid) {
  for (const [id, a] of Object.entries(agents)) {
    if (a.active?.uid === uid) return { id, a }
  }
  return null
}

function loadChart(user) {
  if (chartCache.has(user.id)) return chartCache.get(user.id)
  const chart = JSON.parse(fs.readFileSync(user.chartPath, 'utf8'))
  chartCache.set(user.id, chart)
  return chart
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function streamToUid(uid, text, { hideAfterMarker = false } = {}) {
  const marker = '===完整报告==='
  let shown = ''
  let emitted = 0
  for (let i = 0; i < text.length; i += 24) {
    shown += text.slice(i, i + 24)
    let cut = shown.length
    const at = shown.indexOf(marker)
    if (hideAfterMarker && at !== -1) cut = at
    if (cut > emitted) {
      io.to(`u:${uid}`).emit('reading:delta', { text: shown.slice(emitted, cut) })
      emitted = cut
    }
    if (hideAfterMarker && at !== -1) break
    await sleep(18)
  }
}

function scheduleIdle(agentId) {
  const a = agents[agentId]
  if (!a.active) return
  if (a.active.idleTimer) clearTimeout(a.active.idleTimer)
  a.active.idleTimer = setTimeout(() => endReading(agentId, 'finished'), 180_000)
}

async function runReading(socket, uid, question) {
  const found = findActiveByUid(uid)
  if (!found) throw new Error('你还没有排到问卦')
  const { id: agentId, a } = found
  const reading = getReading(a.active.readingId)
  if (!reading) throw new Error('会话已失效')
  if (reading.status !== 'open') throw new Error('这一卦已经问过了')
  if (a.active.busy) throw new Error('上一问还在推演，请稍候')

  a.active.busy = true
  if (a.timer) clearTimeout(a.timer)
  a.timer = setTimeout(() => endReading(agentId, 'timeout'), 12 * 60 * 1000)
  const user = getUser(uid)
  const chart = loadChart(user)
  const meta = { sha256: user.chartSha, analysisDate: user.analysisDate }
  let hexagram = null
  if (agentId === 'ditian' && engineAvailable()) {
    try {
      hexagram = await castMeihua()
    } catch {
      hexagram = null
    }
  }

  reading.question = question
  reading.status = 'streaming'
  reading.hexagram = hexagram
  reading.startedAt = new Date().toISOString()
  reading.name = user.name
  saveReading(reading)

  io.to(`u:${uid}`).emit('reading:started', { reading: publicReading(reading) })

  const ctx = {
    agentId,
    user,
    meta,
    chart,
    digest: user.digest,
    hexagram,
    question,
    history: [],
  }

  try {
    if (!llmEnabled) throw new Error('NO_LLM')
    const messages = buildMessages(ctx)
    const abort = new AbortController()
    a.active.abort = abort
    let full = ''
    let shown = ''
    let emitted = 0
    const marker = '===完整报告==='
    for await (const chunk of streamLLM({ messages, maxTokens: 3600, signal: abort.signal })) {
      full += chunk
      shown += chunk
      let cut = shown.length
      const at = shown.indexOf(marker)
      if (at !== -1) cut = at
      if (cut > emitted) {
        io.to(`u:${uid}`).emit('reading:delta', { text: shown.slice(emitted, cut) })
        emitted = cut
      }
    }
    if (!full.trim()) throw new Error('模型返回为空')
    const { summary, report } = splitReading(full)
    reading.summary = summary
    reading.report = report
    reading.llmHistory = [
      { role: 'user', content: question },
      { role: 'assistant', content: full },
    ]
    reading.status = 'done'
    reading.finishedAt = new Date().toISOString()
    saveReading(reading)
    io.to(`u:${uid}`).emit('reading:done', { reading: publicReading(reading) })
    scheduleIdle(agentId)
  } catch (err) {
    if (a.active?.readingId !== reading.id) return
    if (err.message !== 'NO_LLM') {
      io.to(`u:${uid}`).emit('reading:error', {
        message: '模型调用失败，使用本地排盘演示',
      })
    }
    const demo = buildDemoReading(ctx)
    reading.summary = demo.summary
    reading.report = demo.report
    reading.status = 'done'
    reading.finishedAt = new Date().toISOString()
    reading.demo = true
    reading.error = err.message === 'NO_LLM' ? null : String(err.message || err).slice(0, 300)
    saveReading(reading)
    await streamToUid(uid, demo.summary)
    io.to(`u:${uid}`).emit('reading:done', {
      reading: publicReading(reading),
      note: reading.error ? '模型调用失败，已切换为本地排盘演示' : null,
    })
    scheduleIdle(agentId)
  } finally {
    if (a.active?.readingId === reading.id) {
      a.active.busy = false
      a.active.abort = null
    }
    emitAgentState()
  }
}

async function runFollowup(uid, text) {
  const found = findActiveByUid(uid)
  if (!found) throw new Error('会话已结束')
  const reading = getReading(found.a.active.readingId)
  if (!reading || reading.status !== 'done') throw new Error('主卦尚未完成')
  if (found.a.active.busy) throw new Error('还在推演，请稍候')
  if ((reading.followups || []).length >= 6) throw new Error('本次会话追问已达上限，请另起一卦')

  found.a.active.busy = true
  io.to(`u:${uid}`).emit('reading:delta', { text: '', followup: true })

  try {
    if (!llmEnabled) throw new Error('NO_LLM')
    const user = getUser(uid)
    const chart = loadChart(user)
    const messages = buildMessages({
      agentId: reading.agent,
      user,
      meta: { sha256: user.chartSha, analysisDate: user.analysisDate },
      chart,
      digest: user.digest,
      hexagram: reading.hexagram,
      question: text,
      history: reading.llmHistory || [],
      appendQuestion: false,
    })
    let full = ''
    for await (const chunk of streamLLM({ messages, maxTokens: 1600 })) {
      full += chunk
      io.to(`u:${uid}`).emit('reading:delta', { text: chunk })
    }
    if (!full.trim()) throw new Error('模型返回为空')
    reading.followups = [...(reading.followups || []), { question: text, answer: full, createdAt: new Date().toISOString() }]
    reading.llmHistory = [...(reading.llmHistory || []), { role: 'user', content: text }, { role: 'assistant', content: full }]
    saveReading(reading)
    io.to(`u:${uid}`).emit('reading:followup-done', { followup: { question: text, answer: full } })
    scheduleIdle(reading.agent)
  } catch (err) {
    const answer =
      err.message === 'NO_LLM'
        ? '当前是本地排盘演示模式，没有接入大模型，暂时不能追问。配置 LLM_API_KEY 后，我可以在同一盘面上继续回答。'
        : `追问失败：${String(err.message || err).slice(0, 120)}`
    io.to(`u:${uid}`).emit('reading:followup-done', { followup: { question: text, answer } })
  } finally {
    if (found.a.active) found.a.active.busy = false
  }
}

io.on('connection', (socket) => {
  socket.on('hello', ({ uid, spawn } = {}) => {
    const user = getUser(uid)
    if (!user) {
      socket.emit('fatal', { message: '访客档案不存在，请重新建档' })
      socket.disconnect()
      return
    }
    const sx = clamp(spawn?.x ?? SPAWN.x, BOUNDS.minX, BOUNDS.maxX)
    const sz = clamp(spawn?.z ?? SPAWN.z, BOUNDS.minZ, BOUNDS.maxZ)
    const player = {
      socketId: socket.id,
      uid,
      name: user.name,
      x: sx,
      z: sz,
      ry: SPAWN.ry,
      moving: false,
      avatar: user.avatar,
      joinedAt: Date.now(),
    }
    players.set(socket.id, player)
    socket.data.uid = uid
    socket.join(`u:${uid}`)
    socket.emit('welcome', {
      self: { id: uid, name: user.name, avatar: user.avatar },
      agents: agentSummary(),
      llm: llmInfo,
      incense: user.incense || 0,
    })
    const found = findActiveByUid(uid)
    if (found) {
      if (found.a.active.disconnectTimer) {
        clearTimeout(found.a.active.disconnectTimer)
        found.a.active.disconnectTimer = null
      }
      const reading = getReading(found.a.active.readingId)
      if (reading) {
        socket.emit('reading:ready', { reading: publicReading(reading), agent: AGENTS[found.id] })
      }
    }
    emitAgentState()
  })

  socket.on('move', (data = {}) => {
    const p = players.get(socket.id)
    if (!p) return
    p.x = clamp(data.x, BOUNDS.minX, BOUNDS.maxX)
    p.z = clamp(data.z, BOUNDS.minZ, BOUNDS.maxZ)
    p.ry = Number(data.ry) || 0
    p.moving = Boolean(data.moving)
  })

  socket.on('queue:join', ({ agent } = {}) => {
    const uid = socket.data.uid
    if (!uid) return
    try {
      joinQueue(uid, agent)
    } catch (err) {
      socket.emit('notice', { type: 'error', message: err.message })
    }
  })

  socket.on('queue:leave', ({ agent } = {}) => {
    const uid = socket.data.uid
    if (!uid) return
    leaveQueue(uid, agent)
  })

  socket.on('reading:ask', async ({ question } = {}) => {
    const uid = socket.data.uid
    if (!uid) return
    const text = String(question || '').trim()
    if (text.length < 4) return socket.emit('notice', { type: 'error', message: '请把要问的事写具体一点（至少 4 个字）' })
    if (text.length > 500) return socket.emit('notice', { type: 'error', message: '问题请控制在 500 字以内' })
    try {
      await runReading(socket, uid, text)
    } catch (err) {
      socket.emit('notice', { type: 'error', message: err.message })
    }
  })

  socket.on('reading:followup', async ({ text } = {}) => {
    const uid = socket.data.uid
    if (!uid) return
    const content = String(text || '').trim()
    if (!content) return
    if (content.length > 300) return socket.emit('notice', { type: 'error', message: '追问请控制在 300 字以内' })
    try {
      await runFollowup(uid, content)
    } catch (err) {
      socket.emit('notice', { type: 'error', message: err.message })
    }
  })

  socket.on('reading:end', () => {
    const uid = socket.data.uid
    if (!uid) return
    const found = findActiveByUid(uid)
    if (found) endReading(found.id, 'finished')
  })

  socket.on('disconnect', () => {
    const p = players.get(socket.id)
    players.delete(socket.id)
    if (!p) return
    if (!uidConnected(p.uid)) {
      for (const a of Object.values(agents)) a.queue = a.queue.filter((x) => x !== p.uid)
      const found = findActiveByUid(p.uid)
      if (found) {
        if (found.a.active.disconnectTimer) clearTimeout(found.a.active.disconnectTimer)
        found.a.active.disconnectTimer = setTimeout(() => {
          if (!uidConnected(p.uid)) endReading(found.id, 'disconnected')
        }, 20_000)
      }
    }
    emitAgentState()
  })
})

setInterval(() => {
  if (players.size === 0) return
  const byUid = new Map()
  for (const p of players.values()) {
    const prev = byUid.get(p.uid)
    if (!prev || p.joinedAt >= prev.joinedAt) byUid.set(p.uid, p)
  }
  io.emit(
    'players',
    [...byUid.values()].map((p) => ({
      id: p.uid,
      sid: p.socketId,
      name: p.name,
      x: p.x,
      z: p.z,
      ry: p.ry,
      moving: p.moving,
      avatar: p.avatar,
    })),
  )
}, 100)

/* ------------------------------ 静态站点 ------------------------------ */

const dist = path.resolve('dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => {
    res.sendFile(path.join(dist, 'index.html'))
  })
}

server.listen(PORT, () => {
  console.log(`玄都观已开门：http://localhost:${PORT}`)
  console.log(`模型：${llmInfo.model}${llmEnabled ? '' : '（未配置密钥，使用本地排盘演示）'}`)
  console.log(`命理引擎：${engineAvailable() ? '已连接' : '未找到（检查 ENGINE_ROOT）'}`)
})
