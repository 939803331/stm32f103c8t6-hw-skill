# 样例：RX_USB 的 STM32F103C8T6 核心板（一比一参考设计）

> 来源：Remote_Controller 工程 · 原理图 `SCH_RX_USB` · 页面 `P1`（A4，1170×825）
> 已复制到独立工程 `STM32F103C8T6_CORE_REF`，作为本技能的"金标准样例"。
> 用途：**不用改脚本、只读 `design.json`，就能把这块板子的核心电路原样生成出来。**

## 这个样例覆盖了什么

一块能直接投板的 F103C8T6 最小系统 + 无线 + USB 取电板，包含 8 个功能区：

| 分区 | 画布范围（x / y） | 内容 |
|---|---|---|
| TYPE-A 电路 | 10–300 / 540–815 | USB Type-A 公头取电，D+/D- 引出，D+ 1.5k 上拉 |
| LDO 稳压电路 | 295–615 / 540–815 | AMS1117-3.3，输入/输出各 100nF + 22uF |
| MCU 核心 | 10–300 / 215–540 | STM32F103C8T6（LQFP-48）+ 4 路独立去耦 |
| 晶振电路 | 300–615 / 390–620 | 8MHz HSE + 2×12pF |
| 复位电路 | 615–920 / 390–620 | 10k 上拉 + 100nF + 轻触开关 |
| SWD 下载接口 | 920–1160 / 365–620 | 4P 排针（3V3 / SWDIO / SWCLK / GND） |
| BOOT 模式选择 | 945–1160 / 380–560 | BOOT0 10k 下拉 + 2P 跳线；BOOT1 10k 下拉 |
| NRF24L01 2.4G | 615–1160 / 620–815 | nRF24L01 模块座，SPI1 + CE/CSN/IRQ |

左下角（x≈30–75 / y≈325–445）另有一列网络标签，把 PA11/PA12、PA13/PA14、SPI、BOOT0 等引出到图纸左边缘，方便阅读。

## 元件表（含精确坐标与旋转）

坐标单位 0.01 英寸，取值与 EDA `getState_X/Y` 一致；旋转为 `getState_Rotation` 的逆时针角度。

| 位号 | 值 | 型号 | 立创编号 | 封装 | 坐标 | 旋转 |
|---|---|---|---|---|---|---|
| C1 | 100nF | CC0805KRX7R9BB104 | C49678 | C0805 | 375,675 | 90 |
| C2 | 22uF | CGA0805X5R226M250MT | C6119899 | C0805 | 395,675 | 90 |
| C3 | 22uF | CGA0805X5R226M250MT | C6119899 | C0805 | 520,675 | 90 |
| C4 | 100nF | CC0805KRX7R9BB104 | C49678 | C0805 | 555,675 | 90 |
| C5 | 100nF | CC0805KRX7R9BB104 | C49678 | C0805 | 770,510 | 90 |
| C8 | 100nF | CC0805KRX7R9BB104 | C49678 | C0805 | 105,150 | 90 |
| C9 | 100nF | CC0805KRX7R9BB104 | C49678 | C0805 | 145,150 | 90 |
| C10 | 100nF | CC0805KRX7R9BB104 | C49678 | C0805 | 185,150 | 90 |
| C11 | 100nF | CC0805KRX7R9BB104 | C49678 | C0805 | 220,150 | 90 |
| C15 | 12pF | CL10C120JB8NNNC | C38523 | C0603 | 395,490 | 90 |
| C16 | 12pF | CL10C120JB8NNNC | C38523 | C0603 | 520,470 | 90 |
| H2 | - | B-2100S02P-A110 | C124375 | HDR-TH_2P-P2.54-V-M-1 | 1010,580 | 90 |
| H3 | - | PZ254V-11-04P | C2691448 | HDR-TH_4P-P2.54-V-M | 960,545 | 0 |
| R3 | 1.5kΩ | 0805W8F1501T5E | C4310 | R0805 | 260,670 | 270 |
| R8 | 10kΩ | 0805W8F1002T5E | C17414 | R0805 | 770,550 | 90 |
| R9 | 10kΩ | 0805W8F1002T5E | C17414 | R0805 | 1075,520 | 90 |
| R10 | 10kΩ | 0805W8F1002T5E | C17414 | R0805 | 1005,505 | 90 |
| SW1 | - | TS-1088-AR02016 | C720477 | SW-SMD_L3.9-W3.0-P4.45 | 710,490 | 90 |
| U1 | - | AMS1117-3.3 | C6186 | SOT-223-3 | 460,740 | 0 |
| U3 | - | STM32F103C8T6 | C8734 | LQFP-48 | 160,370 | 0 |
| U4 | - | NRF24L01（个人库） | - | NRF24L01 | 845,730 | 0 |
| USB1 | - | AM90 | C404965 | USB-AM-TH_AM90 | 110,695 | 0 |
| X1 | 8MHz | XL2EL89COI-111YLC-8M | C2973805 | CRYSTAL-SMD_4P-L3.2-W2.5-BL-1 | 465,485 | 0 |

## 网表（18 个网络）

| 网络 | 连接（位号.引脚号） |
|---|---|
| +5V | C1.2, C2.2, U1.1, USB1.1 |
| 3V3 | C3.2, C4.2, C8.2, C9.2, C10.2, C11.2, H2.2, H3.1, R3.2, R8.2, U1.2, U1.4, U3.1, U3.9, U3.24, U3.36, U3.48, U4.2 |
| GND | C1.1, C2.1, C3.1, C4.1, C5.1, C8.1, C9.1, C10.1, C11.1, C15.2, C16.1, H3.4, R9.1, R10.1, SW1.1, U1.3, U3.8, U3.23, U3.35, U3.47, U4.1, USB1.4, USB1.MH1, USB1.MH2, X1.2, X1.4 |
| D+ | R3.1, U3.33（PA12）, USB1.3 |
| D- | U3.32（PA11）, USB1.2 |
| NRST | C5.2, R8.1, SW1.2, U3.7 |
| OSC_IN | C15.1, U3.5（PD0）, X1.1 |
| OSC_OUT | C16.2, U3.6（PD1）, X1.3 |
| BOOT0 | H2.1, R10.2, U3.44 |
| BOOT1 | R9.2, U3.20（PB2） |
| SWDIO | H3.2, U3.34（PA13） |
| SWCLK | H3.3, U3.37（PA14） |
| NRF_SCK | U3.15（PA5）, U4.5 |
| NRF_MISO | U3.16（PA6）, U4.7 |
| NRF_MOSI | U3.17（PA7）, U4.6 |
| NRF_CSN | U3.14（PA4）, U4.4 |
| NRF_CE | U3.13（PA3）, U4.3 |
| NRF_IRQ | U3.12（PA2）, U4.8 |

未接引脚（24 个）：PC13/PC14/PC15、PA0/PA1、PA8/PA9/PA10、PA15、PB0/PB1/PB3-PB15。

## 设计要点核对（对照本技能的铁律）

| 检查项 | 样例做法 | 结论 |
|---|---|---|
| 每个 VDD 独立去耦 | C8/C9/C10（VDD_1/2/3）+ C11（VDDA），各 100nF | ✅ 合规 |
| NRST 上拉 + 对地电容 | R8 10k → 3V3，C5 100nF → GND，SW1 对地 | ✅ 合规 |
| BOOT0 下拉 | R10 10k → GND，H2 跳线可短接到 3V3 进 ISP | ✅ 合规 |
| BOOT1 | R9 10k → GND（PB2） | ✅ 合规 |
| SWD 引出 | H3 4P：3V3 / SWDIO / SWCLK / GND | ✅ 合规 |
| HSE 负载电容 | 8MHz + 2×12pF（晶振 CL=12pF 时 2×(12−Cstray)≈18~24pF，此处偏小但仍可起振） | ⚠ 偏小 |
| VDDA 隔离 | VDDA 直接并在 3V3 上，只做了独立 100nF | ⚠ 未做磁珠/LC 隔离 |
| VBAT | 直接接 3V3，无备份电池 | ℹ 无 RTC 备份 |
| USB 全速识别 | D+ 经 R3 1.5k 上拉到 3V3 | ✅ 正确 |
| LDO 输入/输出 | 见下方"已知问题" | ⚠ **疑似画错** |

## 已知问题（⚠️ 投板前必须确认）

**U1 AMS1117-3.3 的 GND 与 VIN 引脚接反。**

- 该符号引脚：1=GND、2=VOUT、3=VIN（SOT-223 标准：1=GND/ADJ、2=VOUT、3=VIN、tab=VOUT）
- 原理图实际连接：`U1.1(GND) → +5V`，`U1.3(VIN) → GND`
- 后果：实物上 IN 接地、GND 接 5V，LDO 不工作，3V3 无输出
- 已用 EDA 自带网表交叉确认（不是解析误差）
- 修正方法：把 `U1.1` 改接 `GND`、`U1.3` 改接 `+5V`，网表应变成 `+5V: U1.3`、`GND: U1.1`

本样例默认**原样保留**（要"完全复刻"就不能擅自改图），复刻后如需修正，改 `design.json` 里这两条网络或直接在 EDA 里改线。

## 精简核心版（`design-core-only.json`）

从上面这份完整样例派生，**只留 STM32 相关电路**，供"只要最小系统"的场景直接用。

### 删了什么

| 删除对象 | 原因 |
|---|---|
| `USB1`（Type-A 公头）、`R3`（D+ 1.5k 上拉） | USB 取电与枚举电路，与 MCU 核心无关 |
| `U1`（AMS1117-3.3）、`C1`~`C4` | LDO 及输入/输出电容，核心板由外部 3V3 供电 |
| `U4`（nRF24L01）、6 条 `NRF_*` 网络 | 无线模块接口，按项目选配 |
| 网络 `+5V`、`D+`、`D-`、`NRF_*` | 随上述器件一并移除 |
| 对应分区标题与框线 | TYPE-A 电路 / LDO 稳压电路 / NRF24L01 2.4G 无线 |

### 留下什么（15 器件 / 8 网络 + 自动生成网络名另行统计）

| 网络 | 连接（脚数） |
|---|---|
| 3V3 | C8.2 C9.2 C10.2 C11.2 H2.2 H3.1 R8.1 U3.1 U3.9 U3.24 U3.36 U3.48 — **12** |
| GND | C5.1 C8.1 C9.1 C10.1 C11.1 **C15.2** C16.2 H3.4 R9.1 R10.1 SW1.1 U3.8 U3.23 U3.35 U3.47 X1.2 X1.4 — **17** |
| NRST | C5.2 R8.2 SW1.2 U3.7 — **4** |
| OSC_IN | C15.1 U3.5 X1.1 — **3** |
| OSC_OUT | C16.1 U3.6 X1.3 — **3** |
| BOOT0 | H2.1 R10.2 U3.44 — **3** |
| BOOT1 | R9.2 U3.20 — **2** |
| SWDIO | H3.2 U3.34 — **2** |
| SWCLK | H3.3 U3.37 — **2** |

> 网表已用 EDA 自带 netlist 逐脚核验；除 SWDIO/SWCLK 外，导线不挂显式网络名（全靠图形连通），
> 所以图面上不会出现竖排的网络名文字。

器件：U3、C8~C11（去耦）、X1 + C15/C16（晶振）、R8 + C5 + SW1（复位）、R9（BOOT1 下拉）、R10 + H2（BOOT0）、H3（SWD）。

### 布线规则（改布局时照这个来）

**全导线互连**：晶振 / 复位 / BOOT0 / BOOT1 都用实线接到 MCU，不再靠网络名"对接"。

| 规则 | 数值 / 做法 |
|---|---|
| MCU 两侧留白 | 每侧 ≥110 单位，长引脚名（`PC13-TAMPER-RTC`）不得被元件侵入 |
| 左侧通道 | 引脚自上而下，通道 x **递减**（上方引脚更靠左）；竖线一律向下 —— 上方竖线永远落在下方横线左侧，不会穿越 |
| 右侧通道 | 引脚自上而下，通道 x **递增**（上方引脚更靠右），同理避免穿越 |
| 电源符号 | 只用竖直朝向：3V3 上 `rot0` / 下 `rot180`；GND 下 `rot0` / 上 `rot180` —— 侧向符号会让符号内文字转 90° |
| 相邻电源脚 | 符号在 x 方向错开 ≥20，避免外框相接 |
| 器件标签 | 全部 `rotation: 0`；旋转元件（R/C/SW）的位号与值用 `LABEL_OVERRIDE` 指定绝对位置，否则会跟着元件竖排 |
| 4P 排针（脚距 10） | SWDIO/SWCLK 保留两段短引线 + 网络名（实线必然交叉一处）；其余脚位不接电源符号 |
| 功能块标题 | 放在块外侧 50~70 单位（空白区），字号 24 |
| 电源符号文字 | **不显示**（`valueVisible: false`）。3V3/GND 文字无论朝哪都会压到相邻引线，靠符号图形区分即可 |

### 三个自检（改完必跑）

`make-core-only.mjs` 内置两道几何自检，`check-layout.mjs` 查元件重叠：

| 检查 | 判定 |
|---|---|
| 交叉 | 不同正交线段在内部相交 → 报错 |
| T 型短接 | 某网络端点落在另一网络的线段上 → 报错（这个最容易漏，曾造成 3V3 与 GND 整体合并） |
| 元件重叠 | 两个图元包围盒相交 → 报错（`check-layout.mjs`） |
| 文字压线 | 位号/值/注释的文字框与导线相交 → 报错（`check-text.mjs`） |

导出后还必须用 EDA 网表核对一次，几何自检通过 ≠ 电气正确（比如导线没接到引脚端点上）。

### 复刻 & 自检

```bash
node tools/make-core-only.mjs                        # 由完整样例派生精简版 design
node scripts/easyeda/clone-design.js --design assets/reference-designs/rx-usb/design-core-only.json --execute --clear
node tools/check-layout.mjs                          # 元件包围盒重叠（当前 0 处）
node tools/check-text.mjs                            # 文字压线检测（当前 0 处）
node tests/run-all.mjs                               # 三个离线测试案例（3/3 通过）
node tools/extract-sch.mjs --out /tmp/x.json         # 再核 EDA 网表：8 个网络、脚数对得上
node tools/export-page.mjs preview.png PNG           # 导出 PNG 预览（比截屏可靠）
```

预览图：`core-only-view.png`

## 如何复刻

```bash
# 1) 从运行中的 EDA 抓取原始数据（换项目时改 --page）
node tools/extract-sch.mjs --page <页面uuid> --out assets/reference-designs/rx-usb/source-raw.json

# 2) 解析成可复刻的 design.json（含网表、坐标、标签位置、图框）
node tools/analyze-design.mjs

# 3) 在目标原理图页一比一重建（自动分批，约 15s）
node scripts/easyeda/clone-design.js --design assets/reference-designs/rx-usb/design.json --execute --clear

# 4) 校验：以网表 + 坐标为准
node tools/extract-sch.mjs --out <clone-raw.json>
node tools/compare-sch.mjs --a assets/reference-designs/rx-usb/source-raw.json --b <clone-raw.json>
```

### 复刻精度（实测）

| 项目 | 结果 |
|---|---|
| 器件 | 23/23，坐标偏差 **0**，旋转/镜像/封装偏差 **0** |
| 网表 | 18 个网络、全部引脚归属 **完全一致** |
| 电源/地标志 | 29/29（+5V×2、3V3×12、GND×15） |
| 文本注释 | 8/8（字号 30） |
| 分区折线 | 8/8 |
| 斜线段（9 段） | 导线 API 不接受斜线 → 用折线图元替代，视觉一致、电气由网络名保证 |
| 导线显式网络名 | 未逐条写入，由 EDA 按几何连接自动推导（网表已证明等价） |

## 数据文件

| 文件 | 用途 |
|---|---|
| `design.json` | **复刻唯一输入**：23 器件 + 29 电源标志 + 59 导线 + 8 文本 + 8 折线 + 图框 + 18 网络 |
| `source-raw.json` | 原始抓取快照（含 137 引脚、1509 属性、EDA 权威网表），用于比对 |
| `source.esch` | EDA 文档源存档（只读参考；**不能**用 `setDocumentSource` 跨工程载入，库绑定会丢） |
| `page-info.json` | 原页面图框/明细项配置 |
| `clone-view.png` | 复刻结果截图 |
