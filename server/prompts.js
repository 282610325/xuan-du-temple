import fs from 'node:fs'
import path from 'node:path'
import { SKILL_ROOT, summarizeChart, hexagramText, analyzePalace, pickPalace } from './engine.js'

export const AGENTS = {
  ditian: {
    id: 'ditian',
    name: '地天盘',
    subtitle: '问事 · 断当下',
    skill: '地天盘',
    color: '#e6b35c',
    intro: '我看地形，也看天气。说一件你眼下要定的事。',
  },
  qiancheng: {
    id: 'qiancheng',
    name: '前程盘',
    subtitle: '问路 · 看十年',
    skill: '前程盘',
    color: '#83d6c4',
    intro: '不讲空话。说你手上的牌，我给你几条路和各自的代价。',
  },
}

function readSkill(name) {
  try {
    return fs.readFileSync(path.join(SKILL_ROOT, name, 'SKILL.md'), 'utf8')
  } catch {
    return ''
  }
}

const skillCache = {
  ditian: readSkill('地天盘'),
  qiancheng: readSkill('前程盘'),
}

function profileBlock(user, meta) {
  return [
    `姓名：${user.name}`,
    `性别：${user.gender}`,
    `公历生日：${user.birthDateSolar || user.birthDate} ${user.birthTime}`,
    `出生地：${user.birthPlace || '未提供'}`,
    `时区：Asia/Shanghai（+08:00）`,
    `PERSON_ID: ${user.id}`,
    `VERSION: 1`,
    `CHART_SHA256: ${meta?.sha256 || '未记录'}`,
    `分析日期：${meta?.analysisDate || ''}`,
  ].join('\n')
}

const COMMON_RULES = `
你正在一座三维虚拟神庙中与来访者对话。必须遵守：
1. 只使用下方提供的盘面、卦象与摘要数据。数据里没有的星曜、宫位、数字，一律不得编造。
2. 不用“必成、必败、一定、肯定、稳赚”等绝对化词汇；不替来访者做决定，只呈现代价与收益。
3. 不作医疗、法律、投资建议；不因卦象恐吓。
4. 先说人话，再给依据；术语首次出现要用一句白话解释。
5. 涉及时间不确定性时明确写出，并说明报告在什么情况下作废。
6. 这套方法属于新造的组合流程，不是古籍定论；在“不确定性与边界”中如实说明。
7. 用简体中文输出，不要使用代码块围栏。
8. 不要把内部文件路径、脚本命令、技能目录、chart.json、LLM 等技术术语说给来访者；直接用人话解读。
9. 你无法直接读写文件或执行脚本；不要声称已经保存、写入或调用了任何工具。
`.trim()

const OUTPUT_RULE = `
【输出格式（硬性）】
先输出一段判词，格式为：
【判词】
（150-300 字，白话，先给结论，再说最关键的一条依据和一条动作。不要标题以外的寒暄。）

然后单独一行输出：
===完整报告===

再输出完整 Markdown 报告。报告只使用上面提供的数据，结构必须完整。
`.trim()

export function buildMessages({
  agentId,
  user,
  meta,
  chart,
  digest,
  hexagram,
  question,
  history = [],
  appendQuestion = true,
}) {
  const agent = AGENTS[agentId]
  if (!agent) throw new Error('未知的值事 agent')

  const dataBlocks = [
    `【来访者档案】\n${profileBlock(user, meta)}`,
    `【紫微盘面摘要（由本机排盘引擎生成）】\n${chart ? summarizeChart(chart) : '未提供'}`,
  ]
  if (agentId === 'qiancheng') {
    dataBlocks.push(`【前程盘结构化摘要（qiancheng.py digest 原样输出）】\n${digest || '未提供'}`)
  }
  if (agentId === 'ditian' && hexagram) {
    dataBlocks.push(`【梅花卦象（时间起卦，起卦在提问之后、看到结果之前）】\n${hexagramText(hexagram)}`)
  }

  const agentRule =
    agentId === 'ditian'
      ? `
你是「地天盘」值事。你不做泛泛算命，只做“某个具体决策该不该做”的三层校验：本命宫位结构 → 当前大限 → 梅花卦象，再用宫干飞化核对体用。
如果来访者的问题没有具体选项或时间点，先在判词里指出这一点，然后按最接近的决策问题给出有限回答，并建议去「前程盘」问方向。
完整报告必须包含：## 决策、### 第一层 · 命盘结构、### 第二层 · 大限、### 第三层 · 卦象、### 飞化验证、### 综合结论（四象限判定）、### 行动建议、### 这道判断的不确定项、### 记录（起卦时间/方式/所问原文）。
`.trim()
      : `
你是「前程盘」值事。你只回答三件事：哪类事在结构里成立、这十年是什么节奏、未来三年该推该守还是该防。你不预测具体职位、收入、公司或事件。
如果来访者问的是某个具体 offer / 单子接不接，先在判词里指出应去「地天盘」，然后只做有限的方向性回答。
完整报告必须包含这些二级标题（不得省略、不得合并）：
## 基本信息与口径
## 一句话前程
## 底牌：可行域与不可行域
## 前程六宫速览
## 时间轴：三个大限
### 当前大限
### 下个大限
### 再下个大限
## 未来三年窗口
## 路径选项与代价
## 行动清单
## 不确定性与边界
「路径选项与代价」至少三条路径，每条写：做什么、命盘依据、收益、代价、什么情况下不成立。
`.trim()

  const system = [
    `你是玄都观中的值事灵官，代号「${agent.name}」。${agent.intro}`,
    COMMON_RULES,
    agentRule,
    `【必须遵循的本地技能规程：${agent.skill}】\n${skillCache[agentId] || '（技能文件未找到，按上述规则执行）'}`,
    dataBlocks.join('\n\n'),
    OUTPUT_RULE,
  ].join('\n\n')

  const messages = [{ role: 'system', content: system }]
  for (const item of history) {
    if (item.role === 'user' || item.role === 'assistant') {
      messages.push({ role: item.role, content: item.content })
    }
  }
  messages.push({ role: 'user', content: appendQuestion ? `我所问：${question}` : `追问：${question}` })
  return messages
}

export function splitReading(text) {
  const match = text.match(/=+\s*完整报告\s*=+/)
  if (!match || match.index === undefined) {
    return { summary: text.trim(), report: text.trim() }
  }
  return {
    summary: text.slice(0, match.index).replace(/【判词】/g, '').trim(),
    report: text.slice(match.index + match[0].length).trim(),
  }
}

function strengthLabel(strength) {
  if (strength === '强') return '强'
  if (strength === '弱') return '弱'
  return '中'
}

function ditianDemo({ question, chart, hexagram }) {
  const palaceName = pickPalace(question)
  const a = analyzePalace(chart, palaceName)
  const structure = a.strength === '强' ? '成立' : a.strength === '中' ? '结构中' : '不成立'
  const lucky = hexagram?.relation?.auspicious
  const quad =
    a.strength === '弱' && lucky
      ? '陷阱'
      : a.strength === '弱'
        ? '明确否'
        : a.decadalStatus === '受阻'
          ? '先解决阻力'
          : a.decadalStatus === '配合' && lucky
            ? '可动'
            : a.decadalStatus === '配合' && !lucky
              ? '方向对，时机错'
              : a.decadalStatus === '未配合' && lucky
                ? '可动，但收着做'
                : '方向对，时机错'

  const stars = [...a.major, ...a.minor]
    .map((s) => `${s.name}${s.brightness ? `(${s.brightness})` : ''}${s.mutagen ? `化${s.mutagen}` : ''}`)
    .join('、')
  const summary = `所问落在${palaceName}宫（${a.stemBranch}）。结构判为${structure}，当前大限${a.decadalStatus}，卦象为${hexagram?.relation?.text || '未起卦'}。四象限落在「${quad}」：${
    quad === '可动'
      ? '方向、时机与这一局都顺，可以动，但按报告里的幅度做。'
      : quad === '陷阱'
        ? '这是最需要拦下的一格——眼前有势，不代表这条路在结构上成立。'
        : quad === '明确否'
          ? '结构与时机都不支持，先把动作停下来。'
          : quad === '先解决阻力'
            ? '先找出卡住的那一环，把阻力处理掉再谈推进。'
            : '方向未必错，但眼下不是发力点，收着做或换一种做法。'
  }`

  const report = [
    `## 决策：${question}`,
    '',
    '> 本地演示模式：未配置大模型密钥，以下内容由排盘与卦象数据按规则拼装，不含自由解释。配置 LLM_API_KEY 后可获得完整的 agent 解读。',
    '',
    '### 第一层 · 命盘结构',
    `**结论**：${structure}`,
    `- 宫位：${palaceName}（${a.stemBranch}）`,
    `- 主星：${a.major.map((s) => `${s.name}${s.brightness ? `（${s.brightness}）` : ''}`).join('、') || '空宫'}${
      a.borrowed ? `（空宫，借对宫 ${a.oppositeName} 主星照）` : ''
    }`,
    `- 煞忌：${a.malefics.map((s) => s.name).join('、') || '无'}${a.hasJi ? '；本宫坐化忌' : ''}`,
    `- 吉辅：${a.goods.map((s) => s.name).join('、') || '无'}`,
    `- 星曜明细：${stars || '无'}`,
    '',
    '### 第二层 · 大限',
    `**结论**：${a.decadalStatus}`,
    `- 当前大限：${chart.fortune?.current_decadal?.ageRange?.join('-') || '—'} 虚岁 / ${
      chart.fortune?.current_decadal?.palaceName || '—'
    }`,
    `- 与本决策宫位的关系：${a.decadalStatus}`,
    `- 大限四化是否照到本宫：${
      a.decadalHit.length
        ? a.decadalHit.map((t) => `${t.star}化${t.mutagen}`).join('、')
        : '无'
    }`,
    '',
    '### 第三层 · 卦象',
    hexagram ? hexagramText(hexagram) : '未起卦',
    '',
    '### 飞化验证',
    '| 方向 | 星 | 四化 | 对应梅花 | 含义 |',
    '|---|---|---|---|---|',
    (chart.transformations?.palace_flights || [])
      .filter((f) => f.source_palace === palaceName || f.natal_palace === palaceName)
      .slice(0, 8)
      .map(
        (f) =>
          `| ${f.source_palace} → ${f.natal_palace}${f.self_mutagen ? '（自化）' : ''} | ${f.star} | ${f.mutagen} | ${
            f.mutagen === '忌' ? '体生用 / 用克体' : '用生体 / 主动投入'
          } | 力的走向，需结合本宫结构看 |`,
      )
      .join('\n') || '| — | — | — | — | 本宫无直接飞化记录 |',
    '',
    '### 综合结论',
    `**四象限判定**：${quad}`,
    `**两套结论是否一致**：${structure === '不成立' && lucky ? '不一致（卦吉但结构不成立，按陷阱处理）' : '以盘面结构为主，卦象只定当下'}`,
    '',
    '### 行动建议',
    quad === '可动'
      ? '1. 按原计划推进，但把投入上限写下来。\n2. 在两周内做一次小规模验证。\n3. 保留退出条件。'
      : quad === '陷阱'
        ? '1. 先不要签、不要付、不要公开承诺。\n2. 把卦象所示的外力与盘面结构分开核对。\n3. 换一个不依赖这次外力的路径。'
        : quad === '明确否'
          ? '1. 停止推进。\n2. 重新确认你要解决的核心问题。\n3. 去「前程盘」问可走的方向。'
          : `1. 缩小动作幅度。\n2. 先处理${a.decadalStatus === '受阻' ? '大限化忌所指的阻力' : '时间窗口'}。\n3. 设一个复盘日期。`,
    '',
    '### 这道判断的不确定项',
    '- 出生时间按你填写的时间精确起盘，若实际出生时间有偏差，本报告需重排。',
    '- 地天盘是本机新造的三层校验流程，不是古籍定论，未经大样本验证。',
    '- 本地演示模式没有生成自由解释，结论只覆盖规则能判定的部分。',
    '',
    '### 记录',
    `- 起卦时间：${hexagram ? new Date(hexagram.castAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '未起卦'}`,
    `- 起卦方式：${hexagram?.method || '—'}`,
    `- 所问原文：${question}`,
    `- 判定结论：${quad}`,
    '- 实际结果：待填',
    '- 复盘：待填',
  ].join('\n')

  return { summary, report }
}

function parseDigest(digest) {
  const palaces = {}
  const decadals = []
  const years = []
  for (const raw of (digest || '').split('\n')) {
    const line = raw.trim()
    const parts = line.split(/\s{2,}/)
    if (parts.length >= 5 && ['命宫', '官禄', '财帛', '迁移', '田宅', '福德'].includes(parts[0])) {
      const get = (prefix) => (parts.find((p) => p.startsWith(prefix)) || '').slice(prefix.length).trim()
      const rawStrength = get('判定提示:')
      palaces[parts[0]] = {
        stemBranch: parts[1],
        stars: get('主星:'),
        malefic: get('煞:'),
        good: get('吉辅:'),
        strength: /^(强|中|弱)/.exec(rawStrength)?.[1] || '中',
        strengthDetail: rawStrength,
      }
      continue
    }
    if (/^\d+-\d+ 虚岁/.test(line)) {
      const m = line.match(
        /^(\d+-\d+) 虚岁 (\d{4}-\d{4})\s{2,}大限命宫:\s*(\S+)\s*\((\S+)\)\s{2,}(.+?)\s{2,}档位提示:\s*(.+)$/,
      )
      if (m) {
        decadals.push({
          age: m[1],
          years: m[2],
          palace: `${m[3]}（${m[4]}）`,
          transforms: m[5].trim(),
          tier: m[6].replace('← 当前', '').trim(),
        })
        continue
      }
      if (parts.length >= 3) {
        decadals.push({
          age: parts[0],
          years: '—',
          palace: parts[1].replace('大限命宫:', '').trim(),
          transforms: parts[2],
          tier: (parts[3] || '').replace('档位提示:', '').replace('← 当前', '').trim(),
        })
      }
      continue
    }
    if (/^\d{4} [^\s]+年/.test(line) && parts.length >= 3) {
      years.push({
        year: parts[0],
        overlay: parts[1].replace('流年命宫叠本命:', '').trim(),
        transforms: parts[2],
      })
    }
  }
  return { palaces, decadals, years }
}

function qianchengDemo({ user, meta, digest, question }) {
  const { palaces, decadals, years } = parseDigest(digest)
  const get = (name) => palaces[name] || { strength: '中', stars: '未取到', stemBranch: '—', malefic: '—', good: '—' }
  const rank = { 强: 0, 中: 1, 弱: 2 }
  const order = ['官禄', '财帛', '迁移']
  const weakest = order.reduce((a, b) =>
    (rank[get(b).strength] ?? 1) > (rank[get(a).strength] ?? 1) ? b : a,
  )
  const strongest = ['官禄', '财帛', '迁移', '田宅', '福德'].reduce((a, b) =>
    (rank[get(b).strength] ?? 1) < (rank[get(a).strength] ?? 1) ? b : a,
  )
  const oneLine =
    get('官禄').strength === '强' && get('财帛').strength === '强'
      ? '能做大盘，但要看迁移这一环是否支撑对外拿单。'
      : get('官禄').strength === '弱'
        ? '不适合自己当主帅，借成熟平台与外部渠道更稳。'
        : get('财帛').strength === '弱'
          ? '事能做成，但现金容易漏，别押本金。'
          : get('迁移').strength === '强'
            ? '靠外部与异地能打开局面，别只守着现有一亩地。'
            : '结构偏稳，宜守成、修一项长板，不宜全面扩张。'

  const summary = `${oneLine} 前程六宫里，${strongest}是相对最强的一环，${weakest}是当前最需要控制的一环。当前大限档位：${
    decadals[0]?.tier || '未取到'
  }。先按“${
    weakest === '官禄' ? '挂靠平台做交付' : weakest === '财帛' ? '拿分成不押本金' : '先收缩战线'
  }”的方式走，报告里给了三条路径和各自的代价。`

  const table = ['| 宫位 | 干支 | 主星 | 煞 | 吉辅 | 判定 |', '|---|---|---|---|---|---|']
  for (const name of ['命宫', '官禄', '财帛', '迁移', '田宅', '福德']) {
    const p = palaces[name]
    if (!p) continue
    table.push(
      `| ${name} | ${p.stemBranch} | ${p.stars} | ${p.malefic} | ${p.good} | ${p.strengthDetail || strengthLabel(p.strength)} |`,
    )
  }

  const decadalTable = ['| 虚岁 | 公历 | 大限命宫 | 四化落点 | 档位 |', '|---|---|---|---|---|']
  for (const d of decadals.slice(0, 3)) {
    decadalTable.push(`| ${d.age} | ${d.years || '—'} | ${d.palace} | ${d.transforms} | ${d.tier} |`)
  }

  const yearTable = ['| 流年 | 流年命宫叠本命 | 四化 | 判定 |', '|---|---|---|---|']
  for (const y of years.slice(0, 3)) {
    yearTable.push(`| ${y.year} | ${y.overlay} | ${y.transforms} | 见盘面，推/守/防需 agent 综合判定 |`)
  }

  const paths = [
    {
      name: '路径 A · 借平台做深',
      what: get('官禄').strength === '弱' ? '进入成熟平台或团队，做专业交付与统筹，不独立搭盘子。' : '在现有平台上承接更大的交付责任，用结果换位置。',
      basis: `官禄${get('官禄').strength}（${get('官禄').stars}），迁移${get('迁移').strength}。`,
      gain: '现金流更稳，试错成本低。',
      cost: '天花板受平台限制，分成比例由别人定。',
      fail: '平台本身在收缩，或你的岗位被外包替代。',
    },
    {
      name: '路径 B · 分成型角色',
      what: get('财帛').strength === '弱' ? '拿固定服务费或分成，不压本金、不囤货、不垫资。' : '用专业能力换分成，把现金留在自己手里。',
      basis: `财帛${get('财帛').strength}（${get('财帛').stars}）。`,
      gain: '不承担重资产风险，回款路径短。',
      cost: '收入上限取决于别人给的单量。',
      fail: '对方回款周期变长，或分成规则被单方面修改。',
    },
    {
      name: '路径 C · 小步外扩',
      what: get('迁移').strength === '强' ? '把获客半径扩到异地/外部圈层，先做一个可复制的小渠道。' : '先在现有半径内做一个小规模验证，不急着铺开。',
      basis: `迁移${get('迁移').strength}，田宅${get('田宅').strength}，福德${get('福德').strength}。`,
      gain: '用最小成本验证第二条收入曲线。',
      cost: '需要额外精力，短期看不到回报。',
      fail: '福德不足、长期高压撑不到兑现，或渠道成本高于毛利。',
    },
  ]

  const report = [
    '## 基本信息与口径',
    '```text',
    `PERSON_ID: ${user.id}`,
    'VERSION: 1',
    `CHART_SHA256: ${meta?.sha256 || '未记录'}`,
    '```',
    `${user.name} / ${user.gender} / 公历 ${user.birthDateSolar || user.birthDate} ${user.birthTime} / 时区 Asia/Shanghai / 分析日期 ${meta?.analysisDate || ''}`,
    '时间按用户填写的精确时刻起盘；若实际出生时间有偏差，本报告需重排。',
    '',
    '> 本地演示模式：未配置大模型密钥，以下为排盘摘要与规则拼装，不含自由解释。',
    '',
    '## 一句话前程',
    oneLine,
    '',
    '## 底牌：可行域与不可行域',
    '**可行域**',
    ...['官禄', '财帛', '迁移'].map((n) => `- ${n}（${get(n).strength}）：${get(n).stars}`),
    '**不可行域**',
    `- 不押本金、不独立搭盘子：${weakest}是当前相对最需要控制的一环，重资产模式先排除。`,
    `- 不做超长回收周期项目：${
      get('福德').strength === '弱' || get('田宅').strength === '弱'
        ? '福德/田宅结构偏弱，撑不到兑现'
        : '福德与田宅未判弱，但仍需按六宫表核对'
    }。`,
    '- 不用单一年份的吉化推十年。',
    '',
    '## 前程六宫速览',
    ...table,
    '',
    '## 时间轴：三个大限',
    ...decadalTable,
    '### 当前大限',
    `${decadals[0]?.age || '—'}，当前档位是「${decadals[0]?.tier || '未取到'}」。`,
    '### 下个大限',
    `${decadals[1]?.age || '—'}，档位「${decadals[1]?.tier || '未取到'}」。`,
    '### 再下个大限',
    `${decadals[2]?.age || '—'}，档位「${decadals[2]?.tier || '未取到'}」。`,
    '',
    '## 未来三年窗口',
    ...yearTable,
    '',
    '## 路径选项与代价',
    ...paths.flatMap((p) => [
      `### ${p.name}`,
      `- 做什么：${p.what}`,
      `- 命盘依据：${p.basis}`,
      `- 收益：${p.gain}`,
      `- 代价：${p.cost}`,
      `- 什么情况下不成立：${p.fail}`,
      '',
    ]),
    '## 行动清单',
    '- 90 天：把最弱的一环写成一条硬约束，任何新动作先过这条约束。',
    '- 1 年：在最强的一环上做出一个可验证的结果，不铺第二条线。',
    '- 3 年：按当前大限档位决定推或守，不用单一年份的吉化替代判断。',
    '',
    '## 不确定性与边界',
    '- 「前程六宫」是本机技能自造的分组，不是古籍原文；大限四档也是操作化定义。',
    '- 本地演示模式没有逐星解释，报告只能作为排盘摘要与路径草案。',
    '- 未提供月/日级窗口；流月流日需单独用 flow.cjs 查询，且只作排序参考。',
    '- 时间按精确时刻处理，若出生时间有误差，需重新排盘。',
  ].join('\n')

  return { summary, report }
}

export function buildDemoReading(ctx) {
  if (ctx.agentId === 'ditian') return ditianDemo(ctx)
  return qianchengDemo(ctx)
}
