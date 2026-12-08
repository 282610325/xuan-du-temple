# 玄都观 · 3D 虚拟神庙

> 一座建在浏览器里的三维神庙。带着生辰走进来，在殿中向两位值事 agent 问卦，也可以向小道童添香火。

[![Node](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-r169-000000?logo=three.js&logoColor=white)](https://threejs.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socket.io&logoColor=white)](https://socket.io/)

**仓库地址：** https://github.com/282610325/xuan-du-temple

## 这是什么

玄都观把「紫微斗数 + 梅花易数」的本地命理引擎、可配置的大模型、3D 场景和多用户实时排队放在了一起：

- 用户进入页面后建立自己的档案：姓名、性别、公历/农历、出生日期、精确到分钟的出生时间。
- 系统当场生成本命紫微盘，并生成一个可自定义衣色、肤色、发式的 3D 虚拟形象。
- 用户可以在神庙里自由行走，走到两位值事 agent 面前问卦，也可以找小道童添香火。
- 多用户同时在线时，每位 agent 独立排队；轮到时自动打开问卦面板。
- 每一卦都会生成独立的「卦书」结果页，可打印、可复制链接、可回看历史。
- 香火按「1 元 = 1 根」计价，支持支付宝当面付与微信支付 Native 扫码；服务端确认收款后才入账。

> 命理内容仅供自我参照，不构成医疗、法律或投资建议。地天盘与「前程六宫」是本项目自造的操作化方法，不是古籍定论，也未经过大样本验证。

## 截图

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/gate.jpg" alt="入殿登记"></td>
    <td width="50%"><img src="docs/screenshots/temple.jpg" alt="三维神庙"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/shop.jpg" alt="添香火"></td>
    <td width="50%"><img src="docs/screenshots/result.jpg" alt="卦书结果页"></td>
  </tr>
</table>

## 功能

### 三维神庙与虚拟形象

- 程序化搭建的殿宇：双神龛、香案、香炉、灯笼、星空与前庭，不依赖外部 3D 模型。
- 第三人称跟随相机：`WASD` / 方向键行走、拖拽转视角、滚轮远近、点击地面移动。
- 移动端提供虚拟摇杆与互动按钮。
- 用户形象会保存到档案，下一次进入仍是同一副样子；多人在线时其他访客能看到彼此的位置、朝向和姓名。

### 两位值事 agent

| Agent | 回答什么 | 使用的方法 |
|---|---|---|
| **地天盘** | 一个具体决定该不该做：接不接、做不做、走不走 | 本命宫位结构 → 当前大限 → 梅花卦象，再用宫干飞化核对体用 |
| **前程盘** | 未来往哪走、这十年什么节奏、未来三年该推还是该守 | 六宫可行域、大限序列、流年窗口，输出多条路径与各自代价 |

- 排盘由本机的紫微斗数脚本完成，梅花起卦由梅花易数脚本完成。
- agent 的规则直接读取本机 `SKILL.md`，并按技能要求的输出契约生成报告。
- 未配置大模型时自动进入「本地排盘演示模式」，只输出规则能判定的部分，并在界面和结果页明确标注。

### 多人在线与排队

- Socket.IO 实时同步在线玩家，服务端以 10Hz 广播位置。
- 每个 agent 一条独立队列，同一时间只服务一位访客。
- 队列位置、前面还有谁、灵官是否忙碌都会实时推送。
- 用户断线 20 秒后自动释放会话；未提问 4 分钟、问完 3 分钟会自动让位。
- 支持同一访客多标签页；服务端按 `uid` 去重渲染，不会出现重复形象。

### 卦书结果页

- 每卦保存问题、起卦时间、起卦方式、本卦/互卦/之卦、体用关系、完整报告与后续追问。
- 结果页是独立的「纸卷」样式，可打印、复制链接、在历史列表中回看。
- 卦书链接由不可猜测的 UUID 构成；本机数据不依赖数据库。

### 添香火与支付

- 殿内右侧小道童处可添香火：**1 元 = 1 根**，支持任意大于 0 的整数。
- 支持两种真实收款方式：
  - **支付宝当面付**：`alipay.trade.precreate` 预下单二维码 + 主动查单 + 异步通知 RSA2 验签。
  - **微信支付 Native**：`/v3/pay/transactions/native` 二维码 + 主动查单 + 回调 RSA 验签与 AES-256-GCM 解密。
- 金额由服务端按订单计算并校验；金额不符会拒绝入账。
- 订单 30 分钟有效，入账幂等：重复回调、重复点击不会重复加香。
- 未配置商户参数时使用本地测试支付；**一旦检测到真实商户参数，测试支付会自动关闭**，避免免费加香。
- 支付成功通过 WebSocket 实时更新 HUD 中的香火数量。

## 架构

```mermaid
flowchart LR
  B[浏览器<br/>React + Three.js + Socket.IO Client] <-->|WebSocket| S[Node 服务<br/>Express + Socket.IO]
  B -->|HTTP| S
  S --> E[本机命理引擎<br/>chart.cjs / qiancheng.py / iching_divination.py]
  S --> L[OpenAI 兼容模型<br/>流式解读]
  S --> P[支付宝当面付 / 微信 Native]
  S --> D[(data/<br/>用户、卦书、订单)]
```

### 技术栈

- 前端：React 18、Vite、Three.js、@react-three/fiber、@react-three/drei、Socket.IO Client
- 后端：Node.js、Express、Socket.IO、QRCode
- 命理：本机紫微斗数、前程盘、梅花易数脚本
- 大模型：任意 OpenAI 兼容流式接口（默认 DeepSeek）
- 支付：支付宝当面付、微信支付 Native
- 存储：本地 JSON 文件，无数据库依赖

## 快速开始

### 1. 环境要求

- Node.js 22+
- Python 3.10+
- 本机已存在「紫薇命数」技能工程（本仓库不包含它），至少包含：
  - `.trae/skills/ziwei-doushu/scripts/chart.cjs`
  - `.trae/skills/前程盘/scripts/qiancheng.py`
  - `.trae/skills/meihua-yishu/scripts/iching_divination.py`
  - 以及 `ziwei-doushu/node_modules` 中的 `iztro` 等依赖

### 2. 安装依赖

```bash
npm install
```

### 3. 配置 `.env`

```bash
cp .env.example .env
```

最少需要确认：

```env
ENGINE_ROOT=/path/to/紫薇命数
```

不配置大模型时可以直接运行，系统会使用本地排盘演示模式。

### 4. 开发模式

```bash
npm run dev
```

- 前端：http://localhost:5173
- 后端：http://localhost:8787

### 5. 生产模式

```bash
npm run build
npm start
```

生产模式由 Node 服务直接托管 `dist/`，入口为 http://localhost:8787。

## 配置详解

### 大模型

```env
LLM_API_KEY=
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
```

- 使用 OpenAI 兼容的 `/chat/completions` 流式接口。
- 未配置 `LLM_API_KEY` 时进入本地演示模式。
- 模型调用失败会自动降级为本地演示，并在界面提示。

### 支付宝当面付

```env
ALIPAY_APP_ID=
ALIPAY_PRIVATE_KEY=
ALIPAY_PUBLIC_KEY=
ALIPAY_GATEWAY=https://openapi.alipay.com/gateway.do
ALIPAY_NOTIFY_URL=https://你的公网域名/api/payments/alipay/notify
```

- 需要开通支付宝「当面付」并获取应用私钥、支付宝公钥。
- 私钥支持 PEM 或纯 Base64，服务端会自动补齐 PEM 头。
- `ALIPAY_NOTIFY_URL` 可选；不配置时仍可通过前端轮询查单入账。

### 微信支付 Native

```env
WECHAT_APP_ID=
WECHAT_MCH_ID=
WECHAT_MCH_SERIAL_NO=
WECHAT_MCH_PRIVATE_KEY=
WECHAT_API_V3_KEY=
WECHAT_NOTIFY_URL=https://你的公网域名/api/payments/wechat/notify
WECHAT_PLATFORM_PUBLIC_KEY=
```

- 需要开通微信支付 Native，并将 appid 与商户号绑定。
- `WECHAT_NOTIFY_URL` 必须是公网 HTTPS，微信要求必填。
- `WECHAT_PLATFORM_PUBLIC_KEY` 用于回调验签；不配置时回调会失败，但前端轮询仍可查单入账。
- 建议同时配置回调，避免用户付款后立刻关闭页面导致不能及时入账。

### 测试支付

```env
PAYMENT_MOCK=1
```

- 没有任何真实商户参数时，默认开启测试支付，面板显示「测试支付」。
- 测试支付会直接把香火记为已支付，仅用于本地联调。
- 配置真实商户参数后，测试支付自动关闭；即使 `PAYMENT_MOCK=1` 也不会出现。

### 支付协议验证情况

- 本地测试支付：下单、支付、加香、HUD 更新、重复支付幂等，均已通过。
- 使用本地 mock 网关 + 测试 RSA 密钥验证了：
  - 支付宝预下单、二维码生成、查单、回调验签、金额不一致拒绝入账；
  - 微信 Native 下单、查单、回调验签与 AES-256-GCM 解密、坏签名拒绝。
- **真实商户的真实扣款未测试**。请先用 1 元订单自行验证后再对外使用。

## 目录结构

```text
.
├── server/
│   ├── index.js          # HTTP API、WebSocket、排队、订单与结算
│   ├── engine.js         # 本机紫微/前程/梅花引擎调用
│   ├── prompts.js        # 两位 agent 的规则、提示词与演示稿
│   ├── llm.js            # OpenAI 兼容流式接口
│   ├── payments.js       # 支付宝/微信支付、验签、二维码
│   ├── store.js          # 用户、卦书、订单的本地存储
│   └── meihua_json.py    # 梅花时间起卦包装
├── src/
│   ├── components/       # 神庙、形象、问卦面板、香火面板、卦书页
│   ├── hooks/useTemple.js
│   ├── config.js
│   ├── App.jsx
│   └── styles.css
├── docs/screenshots/
├── data/                 # 运行时生成，已 gitignore
├── .env.example
└── package.json
```

## 接口概览

| 方法 | 路径 | 说明 |
|---|---|---|
| `POST` | `/api/profiles` | 建档、排盘、生成摘要 |
| `GET` | `/api/users/:uid` | 用户信息、香火数量、卦书列表 |
| `GET` | `/api/readings/:id` | 读取一封卦书 |
| `GET` | `/api/payments/status` | 支付方式可用状态 |
| `POST` | `/api/orders` | 创建香火订单并获取二维码 |
| `GET` | `/api/orders/:id?uid=` | 查询订单并主动查单 |
| `POST` | `/api/orders/:id/mock-pay` | 测试支付成功（仅 mock 模式） |
| `POST` | `/api/payments/alipay/notify` | 支付宝异步通知 |
| `POST` | `/api/payments/wechat/notify` | 微信支付异步通知 |

WebSocket 主要事件：`hello`、`move`、`players`、`queue:join`、`queue:mine`、`reading:ready`、`reading:ask`、`reading:delta`、`reading:done`、`reading:followup`、`incense:update`。

## 数据与隐私

- 所有用户档案、命盘、卦书、订单默认保存在本机 `data/`，不会上传。
- `data/`、`.env`、`node_modules/`、`dist/` 已在 `.gitignore` 中排除。
- 卦书通过 UUID 链接访问，没有账号密码体系；链接本身即访问凭证。
- 如果要部署到公网，建议补充：
  - HTTPS 与反向代理；
  - 用户登录/鉴权；
  - 订单与回调的访问日志和告警；
  - `data/` 的备份与权限控制；
  - 支付回调域名白名单与限流。

## 边界声明

- 命理与占卜不具科学预测效力，不替代医疗、法律、投资建议。
- 地天盘是紫微与梅花的组合校验流程，不是古籍；「前程六宫」与「大限四档」是操作化定义。
- 真实收款需要商户资质、公网回调域名与相应产品开通，代码本身不能替代资质审核。
- 本项目未声明开源许可证，默认保留所有权利；如需商用或分发，请先确认授权方式。
