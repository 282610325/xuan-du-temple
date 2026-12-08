import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { dataPath } from './store.js'

const run = promisify(execFile)

export const ENGINE_ROOT =
  process.env.ENGINE_ROOT || '/Users/yym/Downloads/trae_projects/紫薇命数'
export const SKILL_ROOT = path.join(ENGINE_ROOT, '.trae', 'skills')
const ZIWEI_CHART = path.join(SKILL_ROOT, 'ziwei-doushu', 'scripts', 'chart.cjs')
const QIANCHENG = path.join(SKILL_ROOT, '前程盘', 'scripts', 'qiancheng.py')
const MEIHUA_WRAPPER = path.resolve('server', 'meihua_json.py')

const CONVENTIONS = {
  yearDivide: 'normal',
  horoscopeDivide: 'normal',
  ageDivide: 'normal',
  dayDivide: 'forward',
  algorithm: 'default',
  fixLeap: true,
}

/** 按出生当地钟表时间求 Asia/Shanghai 的真实 UTC 偏移（兼容 1986-1991 夏令时）。 */
function shanghaiOffset(date, time) {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  for (const hours of [8, 9]) {
    const instant = new Date(Date.UTC(y, m - 1, d, hh, mm) - hours * 3600_000)
    const parts = Object.fromEntries(
      fmt.formatToParts(instant).map((p) => [p.type, p.value]),
    )
    if (
      Number(parts.year) === y &&
      Number(parts.month) === m &&
      Number(parts.day) === d &&
      Number(parts.hour) === hh &&
      Number(parts.minute) === mm
    ) {
      return `+${String(hours).padStart(2, '0')}:00`
    }
  }
  return '+08:00'
}

export function todayShanghai() {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  return fmt.format(new Date())
}

export function engineAvailable() {
  return (
    fs.existsSync(ZIWEI_CHART) &&
    fs.existsSync(QIANCHENG) &&
    fs.existsSync(MEIHUA_WRAPPER)
  )
}

async function nodeJson(args, opts = {}) {
  try {
    const { stdout, stderr } = await run(process.execPath, args, {
      cwd: SKILL_ROOT,
      maxBuffer: 16 * 1024 * 1024,
      timeout: 60_000,
      ...opts,
    })
    return { stdout, stderr }
  } catch (err) {
    const detail = (err.stderr || err.stdout || err.message || '').toString().trim()
    throw new Error(detail || '命理引擎执行失败')
  }
}

async function pythonJson(args, opts = {}) {
  try {
    const { stdout, stderr } = await run('python3', args, {
      maxBuffer: 16 * 1024 * 1024,
      timeout: 60_000,
      env: { ...process.env, ENGINE_ROOT, PYTHONIOENCODING: 'utf-8' },
      ...opts,
    })
    return { stdout, stderr }
  } catch (err) {
    const detail = (err.stderr || err.stdout || err.message || '').toString().trim()
    throw new Error(detail || '命理引擎执行失败')
  }
}

/**
 * 按 ziwei-doushu 的档案规范生成 v0001 档案并排盘。
 * 返回 chart.json 内容与路径。
 */
export async function buildChart(profile, personId) {
  const tmpDir = dataPath('tmp')
  fs.mkdirSync(tmpDir, { recursive: true })
  const tmpInput = path.join(tmpDir, `${crypto.randomUUID()}.json`)

  const birthInput = {
    identity_confirmed: true,
    name: profile.name,
    gender: profile.gender,
    calendar: profile.calendar,
    original_date: profile.birthDate,
    is_leap_month: profile.calendar === 'lunar' ? Boolean(profile.isLeapMonth) : false,
  }
  fs.writeFileSync(tmpInput, JSON.stringify(birthInput, null, 2), 'utf8')

  let normalized
  try {
    const { stdout } = await nodeJson([ZIWEI_CHART, 'normalize', '--input', tmpInput])
    normalized = JSON.parse(stdout)
  } finally {
    fs.rmSync(tmpInput, { force: true })
  }

  const personDir = dataPath('archive', personId)
  const versionDir = path.join(personDir, 'versions', 'v0001')
  fs.mkdirSync(versionDir, { recursive: true })

  const utcOffset = shanghaiOffset(normalized.birth_date, profile.birthTime)

  const input = {
    ...normalized,
    birth_time: profile.birthTime,
    birth_time_range: profile.birthTime,
    time_accuracy: 'exact',
    uncertainty_minutes: 0,
    time_source: '用户在三维神庙中填写',
    time_basis: 'standard',
    birth_place: profile.birthPlace || '未填写（用户未提供出生地）',
    timezone: 'Asia/Shanghai',
    utc_offset: utcOffset,
    dst_confirmed: true,
    longitude: null,
    longitude_source: null,
    analysis_date: todayShanghai(),
    calculation_confirmed: true,
    conventions: { ...CONVENTIONS },
    person_id: personId,
    version: 1,
  }

  const meta = {
    identity_confirmed: true,
    name: normalized.name,
    gender: normalized.gender,
    calendar: normalized.calendar,
    original_date: normalized.original_date,
    birth_date: normalized.birth_date,
    is_leap_month: Boolean(normalized.is_leap_month),
    birth_time: profile.birthTime,
    birth_place: input.birth_place,
    timezone: input.timezone,
    utc_offset: input.utc_offset,
    person_id: personId,
    version: 1,
    status: 'active',
  }

  fs.writeFileSync(path.join(personDir, '基本信息.json'), JSON.stringify(meta, null, 2), 'utf8')
  fs.writeFileSync(path.join(versionDir, 'context.json'), JSON.stringify(input, null, 2), 'utf8')
  const inputFile = path.join(versionDir, 'input.json')
  fs.writeFileSync(inputFile, JSON.stringify(input, null, 2), 'utf8')

  const { stdout } = await nodeJson([ZIWEI_CHART, 'build', '--input', inputFile])
  const result = JSON.parse(stdout.trim().split('\n').pop())
  const chartPath = result.chart_path
  const chart = JSON.parse(fs.readFileSync(chartPath, 'utf8'))
  return {
    chartPath,
    chart,
    sha256: result.sha256,
    birthDateSolar: normalized.birth_date,
  }
}

export async function qianchengDigest(chartPath) {
  const { stdout } = await pythonJson([QIANCHENG, 'digest', '--chart', chartPath])
  return stdout.trim()
}

function starText(star) {
  let text = star.name
  if (star.brightness) text += `(${star.brightness})`
  if (star.mutagen) text += `化${star.mutagen}`
  return text
}

function palaceStars(palace) {
  const major = (palace.majorStars || []).map(starText)
  const minor = (palace.minorStars || []).map(starText)
  const body = palace.isBodyPalace ? '·身宫' : ''
  return `${palace.name}${body}(${palace.heavenlyStem}${palace.earthlyBranch})：${
    major.length ? major.join('、') : '空宫'
  }${minor.length ? '｜' + minor.join('、') : ''}`
}

/** 把 chart.json 压成供地天盘使用的中文摘要，只做数据搬运，不做解释。 */
export function summarizeChart(chart) {
  const lines = []
  const n = chart.natal
  const identity = chart.identity || {}
  lines.push('【档案】')
  lines.push(
    `${identity.name || ''}，${n.gender}，公历 ${n.solarDate} ${chart.input?.birth_time || ''}，农历 ${
      n.lunarDate || ''
    }；${n.fiveElementsClass}，命主 ${n.soul}，身主 ${n.body}；分析日 ${
      chart.fortune?.analysis_date || ''
    }，虚岁 ${chart.fortune?.nominal_age ?? ''}。`,
  )

  lines.push('', '【十二宫】')
  for (const palace of n.palaces || []) {
    lines.push(palaceStars(palace))
  }

  lines.push('', '【三方四正】')
  for (const [name, s] of Object.entries(chart.surrounded_palaces || {})) {
    const target = s?.opposite?.name
    const wealth = s?.wealth?.name
    const career = s?.career?.name
    lines.push(`${name} → 对宫 ${target || '—'}｜财帛位 ${wealth || '—'}｜官禄位 ${career || '—'}`)
  }

  lines.push('', '【本命四化】')
  const natal = (chart.transformations?.natal || []).map(
    (t) => `${t.star}化${t.mutagen}→${t.natal_palace}`,
  )
  lines.push(natal.join('；'))

  lines.push('', '【宫干飞化（重点看命宫/官禄/财帛/迁移）】')
  const flights = {}
  for (const f of chart.transformations?.palace_flights || []) {
    const key = `${f.source_palace}(${f.source_stem})`
    if (!flights[key]) flights[key] = []
    flights[key].push(
      `${f.star}化${f.mutagen}→${f.natal_palace}${f.self_mutagen ? '(自化)' : ''}`,
    )
  }
  for (const [palace, items] of Object.entries(flights)) {
    lines.push(`${palace}：${items.join('，')}`)
  }

  const decadal = chart.fortune?.current_decadal
  if (decadal) {
    lines.push('', '【当前大限】')
    const sh = (chart.transformations?.decadal || [])
      .map((t) => `${t.star}化${t.mutagen}→${t.layer_palace}`)
      .join('，')
    lines.push(
      `${decadal.ageRange?.[0]}-${decadal.ageRange?.[1]} 虚岁 / ${decadal.yearRange?.[0]}-${decadal.yearRange?.[1]}，大限命宫 ${decadal.palaceName}（${decadal.heavenlyStem}${decadal.earthlyBranch}）；四化：${sh || '未计算'}`,
    )
  }

  const yearly = chart.fortune?.yearly
  if (yearly) {
    lines.push('', '【当前流年】')
    const yh = (chart.transformations?.yearly || [])
      .map((t) => `${t.star}化${t.mutagen}→${t.layer_palace}`)
      .join('，')
    lines.push(
      `${yearly.solarDate || ''} ${yearly.lunarDate || ''}，流年命宫 ${yearly.palaceName || ''}（${
        yearly.heavenlyStem || ''
      }${yearly.earthlyBranch || ''}）；四化：${yh || '未计算'}`,
    )
  }

  if (chart.time?.warnings?.length) {
    lines.push('', '【时间提示】')
    lines.push(chart.time.warnings.join('；'))
  }
  return lines.join('\n')
}

const TRIGRAMS = {
  0: { name: '坤', element: '土' },
  1: { name: '震', element: '木' },
  2: { name: '坎', element: '水' },
  3: { name: '兑', element: '金' },
  4: { name: '艮', element: '土' },
  5: { name: '离', element: '火' },
  6: { name: '巽', element: '木' },
  7: { name: '乾', element: '金' },
}
const GENERATES = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' }
const CONTROLS = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' }

function bodyUseRelation(body, use) {
  const b = TRIGRAMS[body]
  const u = TRIGRAMS[use]
  if (!b || !u) return { text: '未判定', auspicious: null }
  if (b.element === u.element) return { text: '比和（同气）', auspicious: true }
  if (GENERATES[u.element] === b.element) return { text: '用生体（外势来助）', auspicious: true }
  if (GENERATES[b.element] === u.element) return { text: '体生用（自身耗泄）', auspicious: false }
  if (CONTROLS[b.element] === u.element) return { text: '体克用（我制得住）', auspicious: true }
  if (CONTROLS[u.element] === b.element) return { text: '用克体（外势压我）', auspicious: false }
  return { text: '未判定', auspicious: null }
}

export async function castMeihua() {
  const { stdout } = await pythonJson([MEIHUA_WRAPPER])
  const raw = JSON.parse(stdout.trim().split('\n').pop())
  const upper = raw.ben.upper
  const lower = raw.ben.lower
  const moving = raw.moving
  const bodyIsUpper = moving >= 4
  const body = bodyIsUpper ? upper : lower
  const use = bodyIsUpper ? lower : upper
  const relation = bodyUseRelation(body, use)
  return {
    castAt: new Date().toISOString(),
    method: '时间起卦（年月日时）',
    ben: { num: raw.ben.num, name: raw.ben.name, upper, lower },
    hu: raw.hu,
    zhi: raw.zhi,
    moving,
    movingName: ['初', '二', '三', '四', '五', '上'][moving - 1] || '',
    body: { ...TRIGRAMS[body], id: body },
    use: { ...TRIGRAMS[use], id: use },
    relation,
  }
}

const TOPIC_PALACES = [
  { keys: ['offer', '工作', '事业', '职位', '晋升', '跳槽', '创业', '公司', '项目', '合作'], palace: '官禄' },
  { keys: ['钱', '投资', '收入', '财', '买卖', '股票', '基金', '回本', '亏'], palace: '财帛' },
  { keys: ['感情', '婚姻', '伴侣', '恋爱', '对象', '结婚', '离婚', '合伙'], palace: '夫妻' },
  { keys: ['房', '搬家', '家宅', '买房', '卖房', '租', '田宅'], palace: '田宅' },
  { keys: ['孩子', '子女', '下属', '团队', '成果', '作品'], palace: '子女' },
  { keys: ['健康', '身体', '病', '手术', '疾厄'], palace: '疾厄' },
  { keys: ['外地', '异地', '迁移', '出国', '换城市', '搬迁', '远行'], palace: '迁移' },
  { keys: ['朋友', '人际', '圈层', '合伙', '客户', '贵人'], palace: '交友' },
]

export function pickPalace(question = '') {
  for (const row of TOPIC_PALACES) {
    if (row.keys.some((key) => question.includes(key))) return row.palace
  }
  return '命宫'
}

const BRIGHT = { 庙: 3, 旺: 3, 得: 2, 利: 2, 平: 1, 不: 0, 陷: 0 }
const MALEFIC = new Set(['擎羊', '陀罗', '火星', '铃星', '地空', '地劫'])
const GOOD = new Set(['左辅', '右弼', '文昌', '文曲', '天魁', '天钺', '禄存'])

export function analyzePalace(chart, name) {
  const palaces = chart.natal?.palaces || []
  const palace = palaces.find((p) => p.name === name) || palaces.find((p) => p.name === '命宫')
  const oppositeName = chart.surrounded_palaces?.[palace.name]?.opposite?.name
  const opposite = palaces.find((p) => p.name === oppositeName)
  const major = [...(palace.majorStars || [])]
  let borrowed = false
  if (major.length === 0 && opposite) {
    major.push(...(opposite.majorStars || []))
    borrowed = true
  }
  const minor = palace.minorStars || []
  const malefics = minor.filter((s) => MALEFIC.has(s.name))
  const goods = [...major, ...minor].filter((s) => GOOD.has(s.name))
  const hasJi = [...major, ...minor].some((s) => s.mutagen === '忌')
  const bright = Math.max(0, ...major.map((s) => BRIGHT[s.brightness] ?? 1))
  let strength = '中'
  if (bright === 0 || hasJi || malefics.length >= 2) strength = '弱'
  else if (bright >= 3 && goods.length > 0 && malefics.length === 0) strength = '强'

  const decadal = chart.fortune?.current_decadal
  const triad = new Set([
    palace.name,
    chart.surrounded_palaces?.[palace.name]?.opposite?.name,
    chart.surrounded_palaces?.[palace.name]?.wealth?.name,
    chart.surrounded_palaces?.[palace.name]?.career?.name,
  ])
  const decadalHit = (chart.transformations?.decadal || []).filter(
    (t) => t.layer_palace === palace.name,
  )
  const blocked = decadalHit.some((t) => t.mutagen === '忌')
  const decadalMatch = decadal && triad.has(decadal.palaceName)
  const decadalStatus = blocked ? '受阻' : decadalMatch ? '配合' : '未配合'

  return {
    palace: palace.name,
    stemBranch: `${palace.heavenlyStem}${palace.earthlyBranch}`,
    major,
    minor,
    borrowed,
    oppositeName,
    malefics,
    goods,
    hasJi,
    strength,
    decadalStatus,
    decadalHit,
  }
}

export function hexagramText(h) {
  const t = (id) => TRIGRAMS[id]?.name || ''
  return [
    `起卦方式：${h.method}`,
    `起卦时间：${new Date(h.castAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`,
    `本卦：第${h.ben.num}卦 ${h.ben.name}（${t(h.ben.lower)}下${t(h.ben.upper)}上）`,
    `互卦：第${h.hu.num}卦 ${h.hu.name}`,
    `之卦：第${h.zhi.num}卦 ${h.zhi.name}`,
    `动爻：${h.movingName}爻`,
    `体卦：${h.body.name}（${h.body.element}，命宫方）`,
    `用卦：${h.use.name}（${h.use.element}，所问之事）`,
    `体用关系：${h.relation.text}`,
  ].join('\n')
}
