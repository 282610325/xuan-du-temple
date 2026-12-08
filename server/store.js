import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data')
const USERS_FILE = path.join(DATA_DIR, 'users.json')
const READINGS_DIR = path.join(DATA_DIR, 'readings')
const ORDERS_DIR = path.join(DATA_DIR, 'orders')

ensureDirs()

function ensureDirs() {
  fs.mkdirSync(READINGS_DIR, { recursive: true })
  fs.mkdirSync(ORDERS_DIR, { recursive: true })
  if (!fs.existsSync(USERS_FILE)) writeJsonAtomic(USERS_FILE, { users: {} })
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8')
  fs.renameSync(tmp, file)
}

export function dataPath(...parts) {
  return path.join(DATA_DIR, ...parts)
}

export function createUser(profile, id = crypto.randomUUID()) {
  const db = readJson(USERS_FILE, { users: {} })
  const user = {
    id,
    createdAt: new Date().toISOString(),
    ...profile,
  }
  db.users[id] = user
  writeJsonAtomic(USERS_FILE, db)
  return user
}

export function getUser(id) {
  if (!id) return null
  const db = readJson(USERS_FILE, { users: {} })
  return db.users[id] || null
}

export function updateUser(id, patch) {
  const db = readJson(USERS_FILE, { users: {} })
  if (!db.users[id]) return null
  db.users[id] = { ...db.users[id], ...patch }
  writeJsonAtomic(USERS_FILE, db)
  return db.users[id]
}

export function saveReading(reading) {
  const file = path.join(READINGS_DIR, `${reading.id}.json`)
  writeJsonAtomic(file, reading)
  return reading
}

export function getReading(id) {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null
  return readJson(path.join(READINGS_DIR, `${id.toLowerCase()}.json`), null)
}

export function listReadings(uid) {
  if (!fs.existsSync(READINGS_DIR)) return []
  const rows = []
  for (const name of fs.readdirSync(READINGS_DIR)) {
    if (!name.endsWith('.json')) continue
    const row = readJson(path.join(READINGS_DIR, name), null)
    if (row && row.uid === uid && row.question) {
      rows.push({
        id: row.id,
        agent: row.agent,
        question: row.question,
        createdAt: row.createdAt,
        summary: row.summary || '',
        status: row.status,
      })
    }
  }
  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
}

export function saveOrder(order) {
  writeJsonAtomic(path.join(ORDERS_DIR, `${order.id}.json`), order)
  return order
}

export function getOrder(id) {
  if (!id || !/^XT[0-9a-f]{30}$/i.test(id)) return null
  return readJson(path.join(ORDERS_DIR, `${id}.json`), null)
}
