const UID_KEY = 'xuanDuUid'

export function getStoredUid() {
  try {
    return localStorage.getItem(UID_KEY)
  } catch {
    return null
  }
}

export function storeUid(uid) {
  try {
    localStorage.setItem(UID_KEY, uid)
  } catch {
    /* ignore */
  }
}

export function clearUid() {
  try {
    localStorage.removeItem(UID_KEY)
  } catch {
    /* ignore */
  }
}

export async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  if (!res.ok) {
    throw new Error(data?.error || `请求失败（${res.status}）`)
  }
  return data
}

export async function createProfile(payload) {
  const data = await api('/api/profiles', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  storeUid(data.user.id)
  return data
}

export async function loadProfile(uid) {
  return api(`/api/users/${uid}`)
}

export async function loadReading(id) {
  return api(`/api/readings/${id}`)
}
