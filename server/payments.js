import crypto from 'node:crypto'
import QRCode from 'qrcode'

const env = process.env

function loadKey(value, type) {
  if (!value) return ''
  const text = String(value).trim().replace(/\\n/g, '\n')
  if (text.includes('-----BEGIN')) return text
  const body = text.replace(/\s+/g, '').match(/.{1,64}/g)?.join('\n') || text
  return `-----BEGIN ${type}-----\n${body}\n-----END ${type}-----`
}

const ALIPAY = {
  appId: env.ALIPAY_APP_ID || '',
  privateKey: loadKey(env.ALIPAY_PRIVATE_KEY, 'PRIVATE KEY'),
  publicKey: loadKey(env.ALIPAY_PUBLIC_KEY, 'PUBLIC KEY'),
  gateway: env.ALIPAY_GATEWAY || 'https://openapi.alipay.com/gateway.do',
  notifyUrl: env.ALIPAY_NOTIFY_URL || '',
}

const WECHAT = {
  appId: env.WECHAT_APP_ID || '',
  mchId: env.WECHAT_MCH_ID || '',
  serialNo: env.WECHAT_MCH_SERIAL_NO || '',
  privateKey: loadKey(env.WECHAT_MCH_PRIVATE_KEY, 'PRIVATE KEY'),
  apiV3Key: env.WECHAT_API_V3_KEY || '',
  notifyUrl: env.WECHAT_NOTIFY_URL || '',
  platformPublicKey: loadKey(env.WECHAT_PLATFORM_PUBLIC_KEY, 'PUBLIC KEY'),
  baseUrl: env.WECHAT_BASE_URL || 'https://api.mch.weixin.qq.com',
}

export const alipayReady = Boolean(
  ALIPAY.appId && ALIPAY.privateKey && ALIPAY.publicKey,
)
export const wechatReady = Boolean(
  WECHAT.appId &&
    WECHAT.mchId &&
    WECHAT.serialNo &&
    WECHAT.privateKey &&
    WECHAT.apiV3Key &&
    WECHAT.notifyUrl,
)
const noRealProvider = !alipayReady && !wechatReady
export const mockEnabled = noRealProvider && env.PAYMENT_MOCK !== '0'

export const INCENSE_PRICE_FEN = 100

export function paymentStatus() {
  return {
    priceFen: INCENSE_PRICE_FEN,
    currency: 'CNY',
    alipay: alipayReady,
    wechat: wechatReady,
    mock: mockEnabled,
    mode: alipayReady || wechatReady ? 'real' : mockEnabled ? 'mock' : 'unconfigured',
  }
}

function rsaSign(content, privateKey) {
  return crypto.sign('RSA-SHA256', Buffer.from(content, 'utf8'), privateKey).toString('base64')
}

function rsaVerify(content, signature, publicKey) {
  try {
    return crypto.verify(
      'RSA-SHA256',
      Buffer.from(content, 'utf8'),
      publicKey,
      Buffer.from(String(signature), 'base64'),
    )
  } catch {
    return false
  }
}

function alipayTimestamp() {
  return new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 19).replace('T', ' ')
}

function alipaySignContent(params) {
  return Object.keys(params)
    .filter(
      (key) =>
        key !== 'sign' &&
        key !== 'sign_type' &&
        params[key] !== undefined &&
        params[key] !== null &&
        params[key] !== '',
    )
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&')
}

async function alipayCall(method, bizContent) {
  if (!alipayReady) throw new Error('支付宝商户参数未配置')
  const params = {
    app_id: ALIPAY.appId,
    method,
    format: 'JSON',
    charset: 'utf-8',
    sign_type: 'RSA2',
    timestamp: alipayTimestamp(),
    version: '1.0',
    biz_content: JSON.stringify(bizContent),
  }
  if (ALIPAY.notifyUrl) params.notify_url = ALIPAY.notifyUrl
  params.sign = rsaSign(alipaySignContent(params), ALIPAY.privateKey)

  const res = await fetch(ALIPAY.gateway, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(20_000),
  })
  const text = await res.text()
  let json
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`支付宝返回异常：${text.slice(0, 200)}`)
  }
  const key = `${method.replaceAll('.', '_')}_response`
  const data = json[key]
  if (!data) throw new Error(`支付宝未返回 ${key}：${text.slice(0, 200)}`)
  if (data.code !== '10000') throw new Error(data.sub_msg || data.msg || '支付宝下单失败')
  return data
}

async function createAlipay(order) {
  const data = await alipayCall('alipay.trade.precreate', {
    out_trade_no: order.id,
    total_amount: (order.amountFen / 100).toFixed(2),
    subject: `玄都观香火 ${order.count} 根`,
    timeout_express: '30m',
  })
  if (!data.qr_code) throw new Error('支付宝未返回付款二维码')
  return { qrCode: data.qr_code }
}

async function queryAlipay(order) {
  const data = await alipayCall('alipay.trade.query', { out_trade_no: order.id })
  return {
    paid: ['TRADE_SUCCESS', 'TRADE_FINISHED'].includes(data.trade_status),
    transactionId: data.trade_no || null,
    amountFen: Math.round(Number(data.total_amount) * 100),
  }
}

export function verifyAlipayNotify(body) {
  if (!ALIPAY.publicKey) throw new Error('支付宝公钥未配置')
  if (!body?.sign) return null
  const content = alipaySignContent(body)
  if (!rsaVerify(content, body.sign, ALIPAY.publicKey)) return null
  return {
    outTradeNo: body.out_trade_no,
    amountFen: Math.round(Number(body.total_amount) * 100),
    transactionId: body.trade_no || null,
  }
}

function wechatNonce() {
  return crypto.randomBytes(16).toString('hex')
}

function wechatAuth(method, urlPath, body) {
  const timestamp = Math.floor(Date.now() / 1000).toString()
  const nonce = wechatNonce()
  const message = `${method}\n${urlPath}\n${timestamp}\n${nonce}\n${body}\n`
  const signature = rsaSign(message, WECHAT.privateKey)
  return `WECHATPAY2-SHA256-RSA2048 mchid="${WECHAT.mchId}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",serial_no="${WECHAT.serialNo}"`
}

async function wechatRequest(method, urlPath, payload) {
  if (!wechatReady) throw new Error('微信支付商户参数未配置')
  const body = payload ? JSON.stringify(payload) : ''
  const res = await fetch(`${WECHAT.baseUrl}${urlPath}`, {
    method,
    headers: {
      Authorization: wechatAuth(method, urlPath, body),
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'xuan-du-temple/1.0',
    },
    body: body || undefined,
    signal: AbortSignal.timeout(20_000),
  })
  const text = await res.text()
  let data = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = { raw: text }
  }
  if (!res.ok) {
    throw new Error(data.message || data.raw || `微信支付返回 ${res.status}`)
  }
  return data
}

async function createWechat(order) {
  if (!WECHAT.notifyUrl) throw new Error('微信支付回调地址未配置')
  const data = await wechatRequest('POST', '/v3/pay/transactions/native', {
    appid: WECHAT.appId,
    mchid: WECHAT.mchId,
    description: `玄都观香火 ${order.count} 根`,
    out_trade_no: order.id,
    notify_url: WECHAT.notifyUrl,
    amount: { total: order.amountFen, currency: 'CNY' },
  })
  if (!data.code_url) throw new Error('微信支付未返回付款二维码')
  return { qrCode: data.code_url }
}

async function queryWechat(order) {
  const urlPath = `/v3/pay/transactions/out-trade-no/${encodeURIComponent(
    order.id,
  )}?mchid=${encodeURIComponent(WECHAT.mchId)}`
  const data = await wechatRequest('GET', urlPath)
  return {
    paid: data.trade_state === 'SUCCESS',
    transactionId: data.transaction_id || null,
    amountFen: data.amount?.total,
  }
}

export function verifyWechatNotify({ headers, rawBody }) {
  if (!WECHAT.platformPublicKey) throw new Error('微信支付平台公钥未配置，无法验签')
  const timestamp = headers['wechatpay-timestamp']
  const nonce = headers['wechatpay-nonce']
  const signature = headers['wechatpay-signature']
  if (!timestamp || !nonce || !signature) return null
  const message = `${timestamp}\n${nonce}\n${rawBody}\n`
  if (!rsaVerify(message, signature, WECHAT.platformPublicKey)) return null

  const body = JSON.parse(rawBody)
  if (body.event_type !== 'TRANSACTION.SUCCESS') return { ignored: true }
  const resource = body.resource || {}
  const ciphertext = Buffer.from(resource.ciphertext || '', 'base64')
  const authTag = ciphertext.subarray(ciphertext.length - 16)
  const encrypted = ciphertext.subarray(0, ciphertext.length - 16)
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    Buffer.from(WECHAT.apiV3Key, 'utf8'),
    Buffer.from(resource.nonce, 'utf8'),
  )
  decipher.setAuthTag(authTag)
  decipher.setAAD(Buffer.from(resource.associated_data || '', 'utf8'))
  const plain = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
  const tx = JSON.parse(plain)
  if (tx.trade_state !== 'SUCCESS') return { ignored: true }
  return {
    outTradeNo: tx.out_trade_no,
    amountFen: tx.amount?.total,
    transactionId: tx.transaction_id || null,
  }
}

export async function createPayment(order) {
  if (order.mode === 'mock') return { mock: true, qrCode: null }
  if (order.provider === 'alipay') return createAlipay(order)
  if (order.provider === 'wechat') return createWechat(order)
  throw new Error('不支持的支付方式')
}

export async function queryPayment(order) {
  if (order.mode === 'mock') return { paid: false }
  if (order.provider === 'alipay') return queryAlipay(order)
  if (order.provider === 'wechat') return queryWechat(order)
  throw new Error('不支持的支付方式')
}

export async function makeQrImage(text) {
  if (!text) return null
  return QRCode.toDataURL(text, {
    width: 320,
    margin: 1,
    color: { dark: '#1b120b', light: '#f6ecd8' },
  })
}
