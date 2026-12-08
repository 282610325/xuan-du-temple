export const AGENT_POSITIONS = {
  ditian: {
    id: 'ditian',
    name: '地天盘',
    subtitle: '问事 · 断当下',
    x: -6.5,
    z: -7.05,
    standZ: -7.05,
    color: '#e6b35c',
    accent: '#ffcf87',
    intro: '我看地形，也看天气。说一件你眼下要定的事。',
    hint: '具体决策 · 接不接 / 做不做 / 走不走',
  },
  qiancheng: {
    id: 'qiancheng',
    name: '前程盘',
    subtitle: '问路 · 看十年',
    x: 6.5,
    z: -7.05,
    standZ: -7.05,
    color: '#83d6c4',
    accent: '#a9f0df',
    intro: '不讲空话。说你手上的牌，我给你几条路和各自的代价。',
    hint: '方向与节奏 · 未来十年怎么走',
  },
}

export const ATTENDANT = {
  id: 'xianghuo',
  name: '小道童',
  subtitle: '添香火',
  x: 8.5,
  z: 5.2,
  color: '#d98a4a',
  accent: '#ffc27a',
  intro: '香火随心，一元一根。添几炷，给殿里续点灯。',
  hint: '一元一根 · 随心添香',
}

export function spawnFor(id = '') {
  let hash = 0
  for (const ch of String(id)) hash = (hash * 31 + ch.codePointAt(0)) >>> 0
  return {
    x: -4 + (hash % 9),
    z: 8 + ((hash >>> 5) % 3),
  }
}
