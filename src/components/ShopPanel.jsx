import { useEffect, useMemo, useState } from 'react'
import { api } from '../api.js'

const PROVIDERS = {
  alipay: { name: '支付宝', hint: '用支付宝扫一扫', color: '#4a90d9' },
  wechat: { name: '微信支付', hint: '用微信扫一扫', color: '#41b883' },
  mock: { name: '测试支付', hint: '未配置商户密钥时的本地测试', color: '#d9ad63' },
}

const QUICK = [1, 3, 6, 9, 18]

function pendingKey(uid) {
  return `xuanDuPendingOrder:${uid}`
}

export default function ShopPanel({ uid, incense, onClose, onBalance }) {
  const [status, setStatus] = useState(null)
  const [balance, setBalance] = useState(incense || 0)
  const [countText, setCountText] = useState('1')
  const [provider, setProvider] = useState('mock')
  const [order, setOrder] = useState(null)
  const [creating, setCreating] = useState(false)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')

  const count = Number.parseInt(countText, 10)
  const valid = Number.isSafeInteger(count) && count > 0 && count <= 99999
  const total = valid ? count : 0

  useEffect(() => {
    let alive = true
    api('/api/payments/status')
      .then((data) => {
        if (!alive) return
        setStatus(data)
        setProvider(data.alipay ? 'alipay' : data.wechat ? 'wechat' : data.mock ? 'mock' : null)
      })
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const saved = localStorage.getItem(pendingKey(uid))
    if (!saved) return
    let alive = true
    api(`/api/orders/${saved}?uid=${uid}`)
      .then((data) => {
        if (!alive) return
        if (data.order?.status === 'pending' || data.order?.status === 'paid') {
          setOrder(data.order)
          setBalance(data.incense ?? balance)
          onBalance(data.incense ?? balance)
          if (data.order.status === 'paid') localStorage.removeItem(pendingKey(uid))
        } else {
          localStorage.removeItem(pendingKey(uid))
        }
      })
      .catch(() => localStorage.removeItem(pendingKey(uid)))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid])

  useEffect(() => {
    if (!order || order.status !== 'pending' || order.mock) return undefined
    let alive = true
    const timer = setInterval(async () => {
      try {
        const data = await api(`/api/orders/${order.id}?uid=${uid}`)
        if (!alive) return
        if (data.order) setOrder(data.order)
        if (typeof data.incense === 'number') {
          setBalance(data.incense)
          onBalance(data.incense)
        }
        if (data.order?.status !== 'pending') {
          localStorage.removeItem(pendingKey(uid))
        }
      } catch {
        /* 网络抖动时继续轮询 */
      }
    }, 2500)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [order?.id, order?.status, order?.mock, uid, onBalance])

  const providers = useMemo(() => {
    if (!status) return []
    const rows = []
    if (status.alipay) rows.push('alipay')
    if (status.wechat) rows.push('wechat')
    if (status.mock) rows.push('mock')
    return rows
  }, [status])

  async function createOrder() {
    if (!valid) {
      setError('香火数量需为大于 0 的整数')
      return
    }
    if (!provider) {
      setError('请先选择支付方式')
      return
    }
    setError('')
    setCreating(true)
    try {
      const data = await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({ uid, provider, count }),
      })
      setOrder(data.order)
      localStorage.setItem(pendingKey(uid), data.order.id)
    } catch (err) {
      setError(err.message)
    } finally {
      setCreating(false)
    }
  }

  async function mockPay() {
    if (!order) return
    setPaying(true)
    setError('')
    try {
      const data = await api(`/api/orders/${order.id}/mock-pay`, {
        method: 'POST',
        body: JSON.stringify({ uid }),
      })
      setOrder(data.order)
      setBalance(data.incense)
      onBalance(data.incense)
      localStorage.removeItem(pendingKey(uid))
    } catch (err) {
      setError(err.message)
    } finally {
      setPaying(false)
    }
  }

  function reset() {
    setOrder(null)
    setCountText('1')
    setError('')
    localStorage.removeItem(pendingKey(uid))
  }

  const paid = order?.status === 'paid'
  const activeProvider = order ? PROVIDERS[order.provider] : null

  return (
    <div className="shop-mask" onClick={onClose}>
      <section className="shop-panel" onClick={(e) => e.stopPropagation()}>
        <header className="shop-head">
          <div className="shop-orb">香</div>
          <div className="shop-title">
            <h2>添香火</h2>
            <p>小道童守着的香案 · 一元一根</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="shop-body">
          <div className="incense-balance">
            <span>你名下已有</span>
            <b>{balance}</b>
            <span>根香火</span>
          </div>

          {!status && !error && <p className="muted">正在问香案…</p>}

          {status && providers.length === 0 && (
            <div className="shop-config">
              <h3>支付尚未配置</h3>
              <p>
                请先在项目根目录的 <code>.env</code> 中填入支付宝或微信支付商户参数，
                然后重启服务。配置完成后这里会出现对应的扫码支付。
              </p>
            </div>
          )}

          {!order && status && providers.length > 0 && (
            <>
              <div className="amount-card">
                <div className="amount-line">
                  <button
                    type="button"
                    onClick={() => setCountText(String(Math.max(1, (count || 1) - 1)))}
                  >
                    −
                  </button>
                  <input
                    inputMode="numeric"
                    value={countText}
                    onChange={(e) => setCountText(e.target.value.replace(/[^\d]/g, ''))}
                    aria-label="香火数量"
                  />
                  <button type="button" onClick={() => setCountText(String((count || 0) + 1))}>
                    +
                  </button>
                  <span>根</span>
                </div>
                <div className="quick-amounts">
                  {QUICK.map((n) => (
                    <button
                      type="button"
                      key={n}
                      className={count === n ? 'on' : ''}
                      onClick={() => setCountText(String(n))}
                    >
                      {n} 根
                    </button>
                  ))}
                </div>
                <div className="amount-total">
                  应付 <b>¥{total.toFixed(2)}</b>
                </div>
              </div>

              <div className="shop-label">选择支付方式</div>
              <div className="provider-tabs">
                {providers.map((id) => (
                  <button
                    type="button"
                    key={id}
                    className={`${provider === id ? 'on' : ''} ${id}`}
                    onClick={() => setProvider(id)}
                  >
                    <i />
                    {PROVIDERS[id].name}
                  </button>
                ))}
              </div>
              {provider === 'mock' && (
                <p className="shop-note">
                  当前未配置真实商户密钥，测试支付会直接把香火记到你的名下。
                </p>
              )}

              <button
                className="primary-btn shop-submit"
                onClick={createOrder}
                disabled={creating || !valid}
              >
                {creating ? '正在点香…' : `添 ${total} 根香火`}
              </button>
              <p className="shop-note center">支付成功后，香火自动记入你的名下。</p>
            </>
          )}

          {order && order.status === 'pending' && (
            <div className="pay-view">
              <div className="pay-head">
                <span>{activeProvider?.name}</span>
                <b>¥{(order.amountFen / 100).toFixed(2)}</b>
              </div>
              <p className="pay-count">添 {order.count} 根香火</p>

              {order.mock ? (
                <div className="mock-pay">
                  <div className="mock-mark">测试</div>
                  <h3>测试支付订单</h3>
                  <p>当前未配置真实商户密钥。点击下方按钮模拟支付成功，香火会立即入账。</p>
                  <button className="primary-btn" onClick={mockPay} disabled={paying}>
                    {paying ? '正在入账…' : '模拟支付成功'}
                  </button>
                </div>
              ) : (
                <>
                  {order.qrImage && (
                    <div className="pay-qr">
                      <img src={order.qrImage} alt="支付二维码" />
                    </div>
                  )}
                  <p className="pay-hint">
                    请用{activeProvider?.name}扫一扫，支付完成后本页会自动确认。
                  </p>
                  <p className="pay-expire">
                    二维码有效期至{' '}
                    {new Date(order.expiresAt).toLocaleTimeString('zh-CN', {
                      timeZone: 'Asia/Shanghai',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </>
              )}

              <div className="pay-actions">
                <button className="ghost-btn" onClick={reset}>
                  重新选择
                </button>
                <span className="pay-status">
                  <i />
                  等待支付中
                </span>
              </div>
              <p className="shop-note center">
                关闭后二维码会保留，回到小道童处可继续查看。
              </p>
            </div>
          )}

          {order && order.status === 'expired' && (
            <div className="pay-view">
              <h3>这笔香火订单已过期</h3>
              <p className="muted">没有产生扣款。请重新添一次。</p>
              <button className="primary-btn" onClick={reset}>
                重新添香
              </button>
            </div>
          )}

          {order && order.status === 'failed' && (
            <div className="pay-view">
              <h3>订单未能完成</h3>
              <p className="muted">{order.error || '支付服务暂时不可用，请稍后再试。'}</p>
              <button className="primary-btn" onClick={reset}>
                重新添香
              </button>
            </div>
          )}

          {paid && (
            <div className="shop-success">
              <div className="success-seal">香</div>
              <h3>香火已入账</h3>
              <p>
                <b>+{order.count}</b> 根香火
              </p>
              <p className="muted">你名下现在共有 {balance} 根香火。</p>
              <div className="success-actions">
                <button className="primary-btn" onClick={reset}>
                  再添一炷
                </button>
                <button className="ghost-btn" onClick={onClose}>
                  收好了
                </button>
              </div>
            </div>
          )}

          {error && <div className="form-error">{error}</div>}
        </div>
      </section>
    </div>
  )
}
