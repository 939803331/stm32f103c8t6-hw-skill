---
name: stm32f103c8t6-hw
description: >-
  STM32F103C8T6 最小系统硬件复用技能。把 LQFP48 的电源/去耦、HSE 晶振、复位、BOOT0、SWD 调试口
  这一套「MCU 核心电路」沉淀成可移植模块，新项目直接搬用，不必重画原理图。
  触发词：STM32F103C8T6 / F103C8 / C8T6 / 最小系统 / 核心板 / LQFP48 / 原理图 / PCB / 移植 /
  复刻原理图 / 复制原理图 / 照这个样例生成。
  适用场景：新建 STM32 项目、给已有底板加 MCU、把旧项目从 F103 换到新板、快速出一版验证板。
license: MIT
compatibility: Node.js 18+；PCB 自动化部分需嘉立创EDA(EasyEDA)专业版 + run-api-gateway 扩展
metadata:
  version: "0.1.0"
  mcu: STM32F103C8T6
  package: LQFP-48
---

# STM32F103C8T6 硬件复用技能

目标只有一个：**新项目里 15 分钟内把 MCU 核心电路搬完，然后专心画业务电路。**

核心电路 = MCU + 电源/去耦 + HSE 晶振 + 复位 + BOOT0 + SWD + 必要 IO 引出。
这些电路在 99% 的 F103C8 项目里长得一模一样，差别只在「要不要 LSE」「要不要 USB」「IO 怎么引」。

## 什么时候用

- 新建 F103C8T6 项目，不想再抄一遍最小系统
- 从旧项目复制原理图，但怕漏了去耦或 BOOT0 下拉
- 要出验证板 / 核心板 / 传感器底板
- 审一张别人画的 F103 原理图，找漏项

## 工作流

### Step 0 — 先问 5 个问题（决定要搬多少）

| 问题 | 影响 |
|---|---|
| 用内部 RC 还是外部晶振？ | 内部 HSI 精度 ±1%，USB/CAN/高波特率串口 **必须** 用 HSE |
| 要不要 RTC 备份域？ | 决定 VBAT 接法 + 是否加 32.768kHz（LSE） |
| 用 USB 吗？ | PA11/PA12 要留 ESD、可能要串 22Ω |
| 用 CAN 吗？ | PA11/PA12 或 PB8/PB9，需外部收发器 |
| 有没有模拟量采集？ | VDDA 要 LC/磁珠隔离 + 独立滤波，ADC 参考才稳 |

没问清就搬，后面 90% 要返工。

### Step 1 — 定型电源与去耦

读 [references/power-and-decoupling.md](references/power-and-decoupling.md)。
铁律：**每个 VDD 引脚各配一个 100nF，不许几个脚共用一个。**

### Step 2 — 定型时钟与复位

读 [references/clock-and-reset.md](references/clock-and-reset.md)。
记两个数：HSE 负载电容 `C = 2 × (CL − Cstray)`，NRST 上拉 10kΩ + 100nF 到地。

### Step 3 — 定型 BOOT 与调试口

读 [references/boot-and-swd.md](references/boot-and-swd.md)。
铁律：**BOOT0 必须 10kΩ 下拉**，悬空是「偶发不进 Flash / 上电随机」的头号元凶。

### Step 4 — 分配 IO

读 [references/pinout-lqfp48.md](references/pinout-lqfp48.md)，把项目用的外设对到引脚上，写进蓝图。
注意三个坑：PA13/PA14 是 SWD 不能占；PB3/PB4/PA15 默认是 JTAG，要用得先关 JTAG；PC13/14/15 驱动能力弱。

### Step 5 — 生成/修改蓝图

复制 [assets/mcu-core.blueprint.json](assets/mcu-core.blueprint.json)，改 `components` 坐标、`nets` 网络表。
蓝图是「机读的原理图」，也是这个技能唯一的复用载体——改它，不用改脚本。

### Step 6 — 校验

```bash
node scripts/validate-blueprint.mjs assets/mcu-core.blueprint.json
```

会检查：电源脚是否都上了网、BOOT0 是否有下拉、NRST 是否有上拉、晶振是否配了负载电容、
每个 VDD 是否有独立去耦、有没有把 SWD 脚占作普通 IO。**校验不过就别往下走。**

### Step 7 — 落到 EDA

两条路，选一条：

**A. 嘉立创EDA 自动放置**（需 EasyEDA 专业版 + 桥接扩展，见 [scripts/easyeda/README.md](scripts/easyeda/README.md)）
```bash
node scripts/easyeda/place-mcu-core.js --blueprint assets/mcu-core.blueprint.json --print
```
把输出的代码块贴进桥接 `/execute`，元件按蓝图一次性摆好，并导出接线清单。

**B. 手工照抄**
按 [references/bom-minimal.md](references/bom-minimal.md) 的 BOM 摆件，按蓝图里的 `nets` 连线，
网络名一个字母都别改（改了就失去可移植性）。

### Step 8 — 画 PCB

读 [references/pcb-layout-rules.md](references/pcb-layout-rules.md)。先摆去耦和晶振，再考虑别的。
核心板的摆件/45° 手工布线/文字分离脚本依次是 `tools/pcb-layout.mjs` →
`tools/pcb-route-manual.mjs` → `tools/pcb-text-clean.mjs`；改完跑
`tools/pcb-drc-summary.mjs` 和 `tools/export-pcb-view.mjs <png>` 复验。
右侧 C8/R9 必须同 x 且中心距 ≥190mil，详见
[references/pcb-layout-rules.md §9](references/pcb-layout-rules.md)。

### Step 9 — 过移植检查清单

[references/porting-checklist.md](references/porting-checklist.md)，逐项打勾。这是唯一能防止「板子回来不启动」的东西。

### Step 10 — 按样例一比一复刻（需要"长得跟参考板一样"时走这条）

本技能带一份**金标准样例**：[references/reference-design-rx-usb.md](references/reference-design-rx-usb.md)。
它把 `SCH_RX_USB` 那张图（Type-A 取电 + AMS1117 + F103C8T6 + 8MHz + 复位 + BOOT + SWD + nRF24L01）的
**每个元件坐标、每根导线、每个电源符号、每条注释**都冻结在 `assets/reference-designs/rx-usb/design.json` 里。

```bash
# 在目标工程的目标原理图页上重建（先切好页面）
node scripts/easyeda/clone-design.js --design assets/reference-designs/rx-usb/design.json --execute --clear

# 校验：器件 23/23、坐标 0 偏差、18 个网络完全一致
node tools/extract-sch.mjs --out clone-raw.json
node tools/compare-sch.mjs --a assets/reference-designs/rx-usb/source-raw.json --b clone-raw.json
```

**要改布局**就改 `design.json`（`parts[].x/y`、`wires[].line`），不用动脚本。
**要把别的图也变成样例**，跑 `tools/extract-sch.mjs` → `tools/analyze-design.mjs` 就得到同结构的 design.json。
**只要纯 MCU 最小系统**（去掉 USB 取电/LDO/nRF24L01），用派生版：

```bash
node tools/make-core-only.mjs     # → design-core-only.json（15 器件 / 8 网络，全导线互连）
node scripts/easyeda/clone-design.js --design assets/reference-designs/rx-usb/design-core-only.json --execute --clear
node tools/check-layout.mjs       # 元件包围盒重叠检测，应为 0
node tools/check-text.mjs         # 文字压线检测，应为 0
node tools/export-page.mjs preview.png PNG   # 导出 PNG 核对版式（截屏 API 常返回空白）
node tools/extract-sch.mjs --out /tmp/x.json # 再核 EDA 网表：GND 16 / 3V3 12 / NRST 4 …
```

派生版是**全实线互连**：晶振、复位、BOOT0、BOOT1 都直接连到 MCU，不靠网络名拼图；
文字全部水平（旋转元件用 `LABEL_OVERRIDE` 定绝对坐标），电源符号只用竖直朝向。
布线规则、三项自检、每个网络的脚数见
[references/reference-design-rx-usb.md](references/reference-design-rx-usb.md#布线规则改布局时照这个来)。

复刻时踩过的坑（改脚本前必读）：

| 坑 | 现象 | 处理 |
|---|---|---|
| 器件 uuid 跨工程漂移 | `create({libraryUuid, uuid})` 卡死 30s 或返回 undefined | 一律按 **LCSC 编号**（`lib_Device.getByLcscIds`）或器件名搜索重新解析 |
| `create` 的 rotation 与 `getState_Rotation` 反向 | 90° 放进去变 270° | 传入 `(360 - rotation) % 360` |
| 导线只接受正交 | 斜线段 `create failed` | 拆成简单段；斜线段退回用折线图元（视觉一致，电气靠网络名） |
| 图框不能靠 `modifySchematicPageTitleBlock` | "明细表定义尚未就绪" | 新建页自带 `Drawing-Symbol_A4` 图框元件，别去改明细项 |
| `setDocumentSource` 不能跨工程复制 | 图元在、但库绑定/网表全空 | 只用它读存档，复制走 `clone-design.js` |
| 导线不给网络名后，3V3 与 GND 整体合并 | 某条 GND 引线的**端点**落在 3V3 导线段中间（T 型短接），交点检测查不出来 | `make-core-only.mjs` 内置 T 型短接自检；改完必须再核一次 EDA 网表 |
| 旋转元件的值跟着竖排 | R/C/SW 转 90° 后位号、值也是竖的 | 用 `LABEL_OVERRIDE` 给绝对坐标 + `rotation: 0` |
| 电源符号自带的 3V3/GND 文字压线 | 文字默认位置落在引线上，或压住符号图形本身 | 按符号朝向把文字放到图形外侧：3V3 偏 17、GND 偏 26（两者符号高度不同） |
| 引线方向与符号朝向矛盾 | 引线自上而下接入，符号却朝上 → 引线穿过符号图形 | 引线来向的**反侧**才是符号朝向：从上方来就朝下 |

## 自测

```bash
node tests/run-all.mjs    # 3 个离线案例：蓝图校验 / 派生+几何自检 / 设计完整性
```

改完脚本或蓝图先跑它，全绿再动 EDA。

## 目录说明

```
references/   硬件规范（引脚表、电源、时钟、BOOT/SWD、BOM、PCB 规则、检查清单、真实样例说明）
assets/       蓝图 JSON + BOM CSV + reference-designs/（真实工程导出的可复刻样例）
scripts/      蓝图校验 + 嘉立创EDA 自动放置 + 样例复刻（clone-design.js）
tools/        EDA 数据管道：抓取(extract) → 解析(analyze) → 比对(compare) → 截图(snapshot)
tests/        离线可跑的验收案例（蓝图校验 / 派生自检 / 设计完整性）
examples/     一个完整的最小系统实例
```

## 不要做的事

- 不要为了省 2 个电容把去耦合并——省的是几毛钱，赔的是整批板子
- 不要给 VDDA 直接怼 3.3V 网络（ADC 精度直接掉到 8 位水平）
- 不要用 HSI 做 USB/CAN——时钟偏差超 USB 容限，枚举必挂
- 不要把 PB3/PB4 当普通 IO 用而不关 JTAG——读到的永远是 0
- 不要在晶振下方铺铜走线——起振时间从 2ms 变 20ms 甚至不起振
