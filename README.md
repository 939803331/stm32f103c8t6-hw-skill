# STM32F103C8T6 硬件复用技能

> 把 STM32F103C8T6 最小系统（LQFP-48）沉淀成**可移植、可校验、可在 EDA 里一键重建**的模块。
> 新项目不用再重画一遍原理图 —— 抄蓝图、跑校验、一键复刻，15 分钟拿到 MCU 核心电路。

**`#嘉立创EDA AI生态热身赛`**

[![MCU](https://img.shields.io/badge/MCU-STM32F103C8T6-blue)]()
[![Package](https://img.shields.io/badge/Package-LQFP--48-green)]()
[![Tests](https://img.shields.io/badge/tests-3%2F3%20pass-brightgreen)]()
[![License](https://img.shields.io/badge/License-MIT-yellow)]()

---

## 参赛信息

| 项 | 内容 |
|---|---|
| 赛道 | **AI Agent 赛道 — Agent Skill** |
| 作品形态 | WorkBuddy / Claude Code 等 Agent 宿主可直接加载的技能包（`SKILL.md` + 规范库 + 可执行脚本） |
| 参赛话题 | `#嘉立创EDA AI生态热身赛` |
| 开发周期 | 2026-12-07 起，全部提交在赛事期间（报名窗口 2026-12-03 – 2027-02-12） |
| 依赖 | Node.js ≥ 18，零第三方依赖；EDA 相关功能需嘉立创EDA 专业版 + run-api-gateway 扩展 |

---

## 一、解决什么问题（使用场景）

**目标用户**：用 STM32F103C8T6 做产品/毕设/小批量的硬件工程师、嵌入式开发者、学生团队。

**真实痛点**：F103 最小系统是"抄了无数遍但每次都抄漏"的电路 —— 11 个电源脚、每个 VDD 独立去耦、
HSE 负载电容、BOOT0 下拉、SWD 引出、NRST 上拉。漏一项的代价是打样回来不启动、量产 5%~10% 不良。
而现有 AI 硬件工具大多停留在"生成一段网表文本"，落地到 EDA 里仍要人手摆一遍。

**这个项目的做法**：把电路拆成三层可验证资产 ——

1. **规范层**：11 个电源脚、去耦规则、时钟、BOOT/SWD 全部写成可校验的规则（`references/`）
2. **数据层**：真实工程导出的 `design.json`，坐标 + 导线 + 网表全部冻结（`assets/reference-designs/`）
3. **执行层**：桥接 EDA 的复刻器，按 LCSC 编号重新解析库、分批放置、逐项比对（`scripts/easyeda/`）

于是"新项目复用 MCU 电路"从「重画 + 靠记忆查漏」变成「跑三条命令 + 看自检是否全绿」。

---

## 二、目标验收表

对照立项目标逐项给出可复现的验证方式（全部为实测结果，命令见下一节）。

| 编号 | 目标 | 验收标准 | 状态 | 验证方式 |
|---|---|---|---|---|
| G-01 | 蓝图可校验 | 8 类硬性规则全部通过，错误数 0 | ✅ | 案例 1 |
| G-02 | 精简版可派生 | 15 器件 / 29 电源符号，交叉 0、T 型短接 0 | ✅ | 案例 2 |
| G-03 | 设计文件自洽 | 15 器件齐全、8 个电气网络、无悬空导线/符号 | ✅ | 案例 3 |
| G-04 | 真实图可复刻 | 23 器件全部落位，坐标偏差 0，18 个网络完全一致 | ✅ | 案例 4（需 EDA） |
| G-05 | 复刻结果可校验 | 器件/坐标/旋转/封装/网表/电源符号逐项比对 | ✅ | 案例 4（需 EDA） |
| G-06 | 版式合规 | 元件包围盒重叠 0 处、文字压线 0 处 | ✅ | 案例 2 + 4 |
| G-07 | 编辑可增量 | 改 `design.json` 坐标即可重排，脚本零改动 | ✅ | 文档「蓝图怎么改」 |
| G-08 | 全流程零依赖 | 案例 1–3 只需 Node.js，无网络、无需 EDA | ✅ | `node tests/run-all.mjs` |

> 说明：G-04/G-05 依赖本机运行中的嘉立创EDA，属于"有人在场时才可复现"的项，因此单列；
> 案例 1–3 是完全离线的纯 Node 校验，评委无需装 EDA 即可复现。

---

## 三、安装

```bash
# 1. 环境：Node.js 18 或更高（本项目无 npm 依赖）
node -v

# 2. 克隆
git clone https://github.com/939803331/stm32f103c8t6-hw-skill.git
cd stm32f103c8t6-hw-skill

# 3. 无需 npm install —— 所有脚本只用 Node 内置模块
```

EDA 相关功能（案例 4）另需：

```bash
# 嘉立创EDA 专业版 + 扩展 run-api-gateway（扩展市场搜索安装）
# 桥接服务来自 easyeda-api 技能：node scripts/bridge-server.mjs
curl http://127.0.0.1:49620/health   # 返回 edaConnected:true 即可
```

详细配置见 [scripts/easyeda/README.md](scripts/easyeda/README.md)。

---

## 四、运行命令与测试案例

### 一键跑全部本地案例

```bash
node tests/run-all.mjs
```

**预期结果**：

```
汇总: 3/3 通过
```

### 案例 1 — 蓝图校验（离线）

```bash
node tests/01-validate-blueprint.mjs
```

校验 `assets/mcu-core.blueprint.json` 的 8 类硬性规则：电源脚齐全、每个 VDD 独立去耦、
NRST 上拉+对地电容、BOOT0 下拉、HSE 负载电容、SWD 引出、VDDA 隔离。

**预期结果**：8 项全部 `[PASS]`，`错误 0`，退出码 0。

<details>
<summary>实际输出（2026-12-08）</summary>

```
[TEST 01] 蓝图校验 — assets/mcu-core.blueprint.json
  蓝图校验: stm32f103c8t6-core v0.1.0
  检查项合计 8  |  通过 8  警告 0  错误 0

    [PASS] PWR-01  11 个电源/特殊脚全部有网络
    [PASS] PWR-02  每个 VDD 都有独立 100nF 去耦
    [PASS] RST-01  NRST 有上拉到 +3V3
    [PASS] RST-02  NRST 有对地电容
    [PASS] BOOT-01  BOOT0 有下拉到 GND
    [PASS] CLK-01  HSE 两侧各有负载电容
    [PASS] DBG-01  SWDIO/SWCLK 已引到排针
    [PASS] VDDA-01  VDDA 已做隔离 + 滤波
  结果: 通过。可以进入放置/画板阶段。

结果: PASS（退出码 0，错误数 0）
```
</details>

### 案例 2 — 派生精简版 + 几何自检（离线）

```bash
node tests/02-derive-core-only.mjs
```

从 23 器件的完整样例里去掉 USB 取电 / AMS1117 LDO / nRF24L01，重新布线成 15 器件的纯 MCU 核心板，
产出的 `design-core-only.json` 同时过两道几何自检：线段交叉、T 型短接。

**预期结果**：`15 器件 / 29 电源符号`、`交叉 0 处`、`T 型短接 0 处`，退出码 0。

<details>
<summary>实际输出（2026-12-08）</summary>

```
[TEST 02] 派生精简版 + 几何自检 — tools/make-core-only.mjs
  ✔ 15 器件 / 29 电源符号 / 29 导线 / 6 文本
    线段 46 段，交叉 0 处，T 型短接 0 处

  ✓ 退出码为 0
  ✓ 器件数 = 15（实测 15）
  ✓ 电源符号数 = 29（实测 29）
  ✓ 交叉 0 处（实测 0）
  ✓ T 型短接 0 处（实测 0）

结果: PASS
```
</details>

### 案例 3 — 设计文件完整性（离线）

```bash
node tests/03-design-integrity.mjs
```

对 `design-core-only.json` 做静态校验：器件清单、库引用、坐标边界，以及把导线/引脚/电源符号
按几何位置合并后统计真正的电气网络，检出悬空导线与悬空电源符号。

**预期结果**：15 器件、≥5 个实线信号网络、SWDIO/SWCLK 各 1 段带名导线（直连 H3）、悬空 0，退出码 0。

<details>
<summary>实际输出（2026-12-09）</summary>

```
[TEST 03] 设计文件完整性 — design-core-only.json
  器件 15 个: C10 C11 C15 C16 C5 C8 C9 H2 H3 R10 R8 R9 SW1 U3 X1
  引脚 80 个、电源符号 29 个、导线 27 条（49 段）
  信号网络 7 个: C5+R8+SW1+U3 | C15+U3+X1 | C16+U3+X1 | H2+U3 | H3+U3 | H3+U3 | R9+U3
  电源符号分组 29 个，未接引脚 33 个，悬空导线 0 段

  ✓ 器件 15 个且无缺失
  ✓ 所有器件带库引用
  ✓ 坐标均在 A4 画布内
  ✓ 实线信号网络 ≥ 5（NRST/OSC×2/BOOT×2）（实测 7）
  ✓ SWDIO/SWCLK 各 1 段带名导线（直连 H3）（实测 2）
  ✓ 无悬空电源符号（实测 0）
  ✓ 无悬空导线（实测 0）

结果: PASS
```
</details>

### 案例 4（可选）— EDA 端到端复刻回环

需要本机运行嘉立创EDA 专业版 + 桥接服务。把真实工程 `SCH_RX_USB` 一比一重建到新工程并逐项比对。

```bash
# 4.1 在目标原理图页重建（约 15 秒）
node scripts/easyeda/clone-design.js --design assets/reference-designs/rx-usb/design.json --execute --clear

# 4.2 导出当前页图元，与原图比对
node tools/extract-sch.mjs --out /tmp/clone.json
node tools/compare-sch.mjs --a assets/reference-designs/rx-usb/source-raw.json --b /tmp/clone.json

# 4.3 版式自检
node tools/check-layout.mjs      # 元件包围盒重叠，应为 0
node tools/check-text.mjs        # 文字与电源符号压线，应为 0

# 4.4 导出预览图
node tools/export-page.mjs preview.png PNG
```

**预期结果**：

| 检查 | 预期 |
|---|---|
| `compare-sch` | 器件 23 vs 23、缺失 0、坐标不一致 0、旋转/封装不一致 0、网表不一致 0、电源标志缺失 0 |
| `check-layout` | 重叠对数 0 |
| `check-text` | 压线 0 处 |
| 精简版网表 | GND 17 脚 / 3V3 12 脚 / NRST 4 脚 / OSC_IN·OUT 各 3 脚 / BOOT0 3 脚 / BOOT1·SWD 各 2 脚 |

### 4.5 核心板 PCB 布局与手工布线

原理图转 PCB 后，按顺序执行（**不调用自动布线**）：

```bash
node tools/pcb-layout.mjs        # 15 器件摆位，方形板 1200×1200mil
node tools/pcb-route-manual.mjs  # 45° 手工布线：电源 0.5mm / 信号 0.254mm
node tools/pcb-text-clean.mjs    # 显示名称、水平摆放、文字框重叠自检
node tools/pcb-drc-summary.mjs   # DRC 分类统计
node tools/export-pcb-view.mjs assets/reference-designs/rx-usb/core-only-pcb.png
```

**预期结果**：布局 15/15、名称位置 15 个且重叠 0 处；右侧 C8 与 R9 同为 `x=340`，
中心距 **190mil（约 4.8mm）**；板框因 API 限制需手工绘制。
实测规则见 [references/pcb-layout-rules.md §9](references/pcb-layout-rules.md)。

---

## 五、模型接入与验证

| 项 | 内容 |
|---|---|
| 宿主 | WorkBuddy（Agent 宿主，加载本技能作为 Skill） |
| 模型 | **DeepSeek-V4.1-Flash** |
| 接入方式 | Agent 宿主 → 模型 API → 按 `SKILL.md` 工作流调用本仓库脚本 |
| 验证日期 | 2026-12-08 |
| 验证内容 | ① 解析 `SCH_RX_USB` 并一比一复刻到新工程；② 派生 15 器件精简版并重排布线；③ 修版式问题（标题压电路、电源符号文字压线）直至三项自检全绿 |
| 运行记录 | 见上方三个测试案例的 `<details>` 实际输出；EDA 端到端见 README 复刻截图与 `assets/reference-designs/rx-usb/core-only-view.png` |
| 复现命令 | `node tests/run-all.mjs`（离线 3 个案例）+ 第四节案例 4 |

> 本项目只声明已实测通过的厂商与模型；不同模型接入同一技能包，只需宿主具备文件读写与命令执行能力，
> 离线案例 1–3 的预期结果与模型无关（纯脚本校验）。

---

## 六、核心能力

### 1. 规范化的最小系统

`assets/mcu-core.blueprint.json` 是机读原理图：元件 + 坐标 + 网络 + 约束，全 JSON。

```json
{ "ref": "C3", "value": "100nF", "x": 640, "y": 360, "note": "VDD_1(24) 独立去耦" }
{ "name": "BOOT0", "pins": ["U1.44", "R2.1", "J2.2"], "note": "10k 下拉；J2 短接到 3V3 进 ISP" }
```

改蓝图就能换项目，不用改脚本。

### 2. 能拦下真错误的校验

| 错误 | 后果 | 校验项 |
|---|---|---|
| BOOT0 悬空 | 量产 5~10% 不上电启动 | `BOOT-01` |
| 三个 VDD 共用一个 100nF | 高负载随机死机 | `PWR-02` |
| VDDA 直连数字 3.3V | ADC 噪声翻 3 倍 | `VDDA-01` |
| 漏接 VBAT / VSSA | 直接不启动 | `PWR-01` |
| SWD 没引排针 | 砖了只能飞线 | `DBG-01` |

### 3. 真实工程的一比一复刻

`assets/reference-designs/rx-usb/` 来自真实工程 `Remote_Controller / SCH_RX_USB`：
Type-A 取电 + AMS1117-3.3 + F103C8T6 + 8MHz HSE + 复位/BOOT/SWD + nRF24L01 接口，
**23 器件、59 根导线、18 个网络的坐标与连接全部冻结**。

实测复刻精度：器件 23/23、坐标偏差 0、网表 18/18 完全一致、电源符号 29/29、注释 8/8。

细节与已知问题（含原图 `U1` 的 GND/VIN 接反）见
[references/reference-design-rx-usb.md](references/reference-design-rx-usb.md)。

### 4. 精简版：只留 MCU 相关

15 器件、8 个电气网络，**全实线互连**（晶振/复位/BOOT 都直连 MCU，不靠网络名拼图），文字全部水平。

```bash
node tools/make-core-only.mjs
node scripts/easyeda/clone-design.js --design assets/reference-designs/rx-usb/design-core-only.json --execute --clear
```

![精简版](assets/reference-designs/rx-usb/core-only-view.png)

### 5. 换成别的图也能用

```bash
node tools/extract-sch.mjs --page <页面uuid> --out my-design-raw.json
node tools/analyze-design.mjs --in my-design-raw.json --out my-design.json
node scripts/easyeda/clone-design.js --design my-design.json --execute --clear
```

---

## 七、目录

```
SKILL.md                         技能主入口（Agent 读这个，按步骤执行）
tests/                           可运行测试案例（3 个离线 + 1 个需 EDA）
  01-validate-blueprint.mjs        案例 1：蓝图校验
  02-derive-core-only.mjs          案例 2：派生精简版 + 几何自检
  03-design-integrity.mjs          案例 3：设计文件完整性
  run-all.mjs                      一键跑全部离线案例
references/
  pinout-lqfp48.md               48 脚完整表 + 复用功能 + 11 个电源脚
  power-and-decoupling.md        电源拓扑、去耦规则、VBAT 三种接法、3.3V 方案
  clock-and-reset.md             HSE/LSE、负载电容公式、复位电路、时钟树
  boot-and-swd.md                BOOT0 启动模式、SWD 接口、救砖流程
  bom-minimal.md                 3 档 BOM（必备/建议/选配）+ 国产替代兼容性
  pcb-layout-rules.md            摆放顺序、去耦/晶振/地/电源走线规则
  porting-checklist.md           40 项移植检查清单（含首件验证）
  reference-design-rx-usb.md     真实样例说明书（分区/元件/网表/布线规则/已知问题）
assets/
  mcu-core.blueprint.json        机读蓝图：18 个元件 + 12 个网络 + 10 条约束
  reference-designs/rx-usb/      真实工程样例：23 器件 + 59 导线 + 18 网络，可一比一复刻
scripts/
  validate-blueprint.mjs         蓝图校验（8 类硬性规则）
  easyeda/place-mcu-core.js      嘉立创EDA 自动放置 + 接线表导出
  easyeda/clone-design.js        样例复刻（按 LCSC 重解析库 + 分批放置 + 斜线兜底）
tools/
  extract-sch.mjs                从运行中的 EDA 抓取原理图（器件/导线/引脚/权威网表）
  analyze-design.mjs             解析成 design.json（网表重建 + 交叉校验）
  compare-sch.mjs                复刻保真度比对
  make-core-only.mjs             派生纯 MCU 精简版 + 几何自检
  check-layout.mjs               元件包围盒重叠检测
  check-text.mjs                 文字/电源符号压线检测
  export-page.mjs                导出原理图 PNG/PDF 预览
examples/
  minimal-bringup.md             从零到一个能跑的板子的完整实例
```

---

## 八、开发记录

从项目启动起连续提交，无"临近截止一次性上传"：

| 提交 | 内容 |
|---|---|
| `21519ef` | 首版：SKILL.md 工作流 + 蓝图 + 校验脚本 + 规范库 |
| `12f2e7a` | 沉淀 RX_USB 真实样例 + extract→analyze→clone→compare 管线 |
| `dc58d5b` | 派生纯 MCU 核心版 + 版式自检/导出工具 |
| `5413322` | 精简版改为全导线互连 + 文字摆正 + T 型短接自检 |
| `20258a3` | SKILL/README 同步做法与踩坑 |
| `7d6d269` | 修标题压电路、电源符号文字压线 + 文字压线检测 |
| 本次 | 补参赛材料（测试案例 / 验收表 / 模型接入），C15 接地修正 |

完整记录：`git log --oneline`。

---

## 九、蓝图怎么改（换项目的正确姿势）

1. 复制 `assets/mcu-core.blueprint.json` 到你的项目
2. 改 `options` 开关（`lse` / `usb` / `can` / `resetButton` …）
3. 改 `components` 里的坐标（`x`/`y`，单位 **0.01 英寸**，1mm ≈ 3.937）
4. 在你的业务 IO 上加网络（不要动 `U1.1/7/8/9/23/24/35/36/44/47/48` 这 11 个）
5. 跑 `node tests/01-validate-blueprint.mjs`，全绿再画板

**不要**为了省事把 `+3V3` 改成 `VCC`、把 `GND` 改成 `0` —— 网络名就是移植的锚点。

---

## 十、适用范围

**适用**：STM32F103C8T6 / C8T6TR（LQFP-48，64KB Flash，20KB RAM）
**可参考**：F103 系列同封装型号（CBT6 128KB；RCT6 是 LQFP-64，引脚不同，要改引脚表）
**不适用**：F0/F4/G0 系列（电源结构、BOOT 机制都不同）

---

## 十一、已知边界

- EDA 自动放置依赖嘉立创EDA 专业版 API（部分接口标 BETA），库检索关键词可能需按你的库调整
- **器件 uuid 跨工程会漂移**，复刻器一律按 LCSC 编号重新解析；无 LCSC 的自定义器件会跳过并告警
- **导线 API 只接受正交线段**，原图中的斜线用折线图元替代（视觉一致，电气由网络名保证）
- SWD 排针 4 脚间距仅 10，SWDIO/SWCLK 用实线直连 H3.2/H3.3，正交走线必然交叉一处（自检登记为允许交叉点 745,335）
- 坐标是"实测样例布局"，实际按你的板框调；校验只看电气连接与版式，不看你的审美
- 案例 4 需要本机 EDA 与桥接服务，无人值守环境只能跑案例 1–3

---

## License

MIT。硬件设计参考不构成任何形式的保证，投板前请自行复核。
