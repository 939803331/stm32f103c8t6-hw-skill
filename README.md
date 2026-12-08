# STM32F103C8T6 硬件复用技能

> 把 STM32F103C8T6 最小系统（LQFP-48）沉淀成**可移植模块**。
> 新项目不用再重画一遍原理图 —— 抄蓝图、跑校验、摆元件，15 分钟搞定 MCU 核心电路。

[![MCU](https://img.shields.io/badge/MCU-STM32F103C8T6-blue)]()
[![Package](https://img.shields.io/badge/Package-LQFP--48-green)]()
[![License](https://img.shields.io/badge/License-MIT-yellow)]()

## 这是什么

一个 **Agent Skill + 硬件规范库**。核心资产是一份「机读原理图」——`assets/mcu-core.blueprint.json`：

```json
{
  "ref": "C3", "value": "100nF", "x": 640, "y": 360,
  "note": "VDD_1(24) 独立去耦"
}
```

```json
{ "name": "BOOT0", "pins": ["U1.44", "R2.1", "J2.2"],
  "note": "10k 下拉；J2 短接到 3V3 进 ISP" }
```

元件 + 坐标 + 网络表 + 约束，全部用 JSON 描述。**改蓝图就能换项目，不用改脚本。**

## 为什么值得用

画 F103 最小系统，80% 的时间花在「重复抄同一套电路」，剩下 20% 花在「抄漏了去耦/BOOT0 然后返工」。

这个项目把 11 个必接电源脚、3 个独立去耦、HSE 负载电容公式、BOOT0 下拉、SWD 引出
全部固化成**可校验的规则**，漏一项脚本就报错。

实测能拦下的错误：

| 错误 | 后果 | 校验项 |
|---|---|---|
| BOOT0 悬空 | 量产 5~10% 不上电启动 | `BOOT-01` |
| 三个 VDD 共用一个 100nF | 高负载随机死机 | `PWR-02` |
| VDDA 直连数字 3.3V | ADC 噪声翻 3 倍 | `VDDA-01` |
| 漏接 VBAT / VSSA | 直接不启动 | `PWR-01` |
| SWD 没引排针 | 砖了只能飞线 | `DBG-01` |

## 快速开始

```bash
git clone https://github.com/939803331/stm32f103c8t6-hw-skill.git
cd stm32f103c8t6-hw-skill
node scripts/validate-blueprint.mjs assets/mcu-core.blueprint.json
```

输出：

```
蓝图校验: stm32f103c8t6-core v0.1.0
检查项合计 8  |  通过 8  警告 0  错误 0
  [PASS] PWR-01  11 个电源/特殊脚全部有网络
  [PASS] PWR-02  每个 VDD 都有独立 100nF 去耦
  [PASS] BOOT-01 BOOT0 有下拉到 GND
  ...
结果: 通过。可以进入放置/画板阶段。
```

零依赖，只需要 Node.js 18+。

### 复刻一块真实板子（样例：RX_USB）

`assets/reference-designs/rx-usb/design.json` 是从真实工程 `Remote_Controller / SCH_RX_USB` 抽出来的样例：
Type-A 取电 + AMS1117-3.3 + STM32F103C8T6 + 8MHz HSE + 复位/BOOT/SWD + nRF24L01 接口，
**23 个器件、59 根导线、18 个网络的坐标与连接全部冻结**。

```bash
# 在目标原理图页上原样重建（约 15 秒）
node scripts/easyeda/clone-design.js --design assets/reference-designs/rx-usb/design.json --execute --clear
```

实测复刻精度：器件 23/23、坐标 0 偏差、网表 18/18 完全一致、电源符号 29/29、注释 8/8。
细节与已知问题见 [references/reference-design-rx-usb.md](references/reference-design-rx-usb.md)。

**只要纯 MCU 最小系统**（去掉 USB 取电 / LDO / nRF24L01）用派生版：15 器件、8 网络，**全实线互连**、文字全水平：

```bash
node tools/make-core-only.mjs
node scripts/easyeda/clone-design.js --design assets/reference-designs/rx-usb/design-core-only.json --execute --clear
node tools/check-layout.mjs          # 元件重叠检测：0
node tools/export-page.mjs out.png PNG
```

想把**别的图**也变成样例：`tools/extract-sch.mjs`（抓）→ `tools/analyze-design.mjs`（解析）→ 得到同结构的 `design.json`。

### 落到嘉立创EDA
```bash
# 生成可粘贴的 EDA 代码
node scripts/easyeda/place-mcu-core.js --blueprint assets/mcu-core.blueprint.json --print

# 或直接通过桥接执行（需 EasyEDA 专业版 + run-api-gateway 扩展）
node scripts/easyeda/place-mcu-core.js --blueprint assets/mcu-core.blueprint.json --execute

# 导出接线清单，手工连线时对照
node scripts/easyeda/place-mcu-core.js --blueprint assets/mcu-core.blueprint.json --export-netlist netlist.csv
```

桥接配置见 [scripts/easyeda/README.md](scripts/easyeda/README.md)。

### 用别的 EDA（Altium / KiCad / AD / 立创EDA 标准版）

不需要脚本。按 [references/bom-minimal.md](references/bom-minimal.md) 摆件，
按蓝图里的 `nets` 连线，网络名一个字母都别改。

## 目录

```
SKILL.md                         技能主入口（Agent 读这个，按步骤执行）
references/
  pinout-lqfp48.md               48 脚完整表 + 复用功能 + 11 个电源脚
  power-and-decoupling.md        电源拓扑、去耦规则、VBAT 三种接法、3.3V 方案
  clock-and-reset.md             HSE/LSE、负载电容公式、复位电路、时钟树
  boot-and-swd.md                BOOT0 启动模式、SWD 接口、救砖流程
  bom-minimal.md                 3 档 BOM（必备/建议/选配）+ 国产替代兼容性
  pcb-layout-rules.md            摆放顺序、去耦/晶振/地/电源走线规则
  porting-checklist.md           40 项移植检查清单（含首件验证）
assets/
  mcu-core.blueprint.json        机读蓝图：18 个元件 + 12 个网络 + 10 条约束
  reference-designs/rx-usb/      真实工程样例：23 器件 + 59 导线 + 18 网络，可一比一复刻
scripts/
  validate-blueprint.mjs         蓝图校验（8 类硬性规则）
  easyeda/place-mcu-core.js      嘉立创EDA 自动放置 + 接线表导出
  easyeda/clone-design.js        样例一比一复刻（按 LCSC 重解析库 + 分批放置 + 斜线兜底）
tools/
  extract-sch.mjs                从运行中的 EDA 抓取原理图（器件/导线/引脚/权威网表）
  analyze-design.mjs             解析成 design.json（网表重建 + 交叉校验）
  compare-sch.mjs                复刻保真度比对
  make-core-only.mjs             派生纯 MCU 精简版（去 USB/LDO/nRF24L01）
  check-layout.mjs               图元包围盒重叠检测（排版自检）
  check-text.mjs                 文字压线检测
  export-page.mjs                导出原理图 PNG/PDF 预览
examples/
  minimal-bringup.md             从零到一个能跑的板子的完整实例
```

## 蓝图怎么改（换项目的正确姿势）

1. 复制 `assets/mcu-core.blueprint.json` 到你的项目
2. 改 `options` 开关（`lse` / `usb` / `can` / `resetButton` …）
3. 改 `components` 里的坐标（`x`/`y`，单位 **0.01 英寸**，1mm ≈ 3.937）
4. 在你的业务 IO 上加网络（不要动 `U1.1/7/8/9/23/24/35/36/44/47/48` 这 11 个）
5. 跑 `validate-blueprint.mjs`，全绿再画板

**不要**为了省事把 `+3V3` 改成 `VCC`、把 `GND` 改成 `0`——网络名就是移植的锚点，改了下次没法自动比对。

## 适用范围

**适用**：STM32F103C8T6 / C8T6TR（LQFP-48，64KB Flash，20KB RAM）
**可参考**：F103 系列同封装型号（CBT6 128KB、RCT6 是 LQFP-64，引脚不同，要改引脚表）
**不适用**：F0/F4/G0 系列（电源结构、BOOT 机制都不同）

## 已知边界

- 蓝图的**自动放置**依赖嘉立创EDA 专业版 API（部分接口标 BETA），库检索关键词可能需按你的库调整
- **自动走线/自动打网络标签**尚未实现 —— 当前导出接线清单人工连，或后续用 `SCH_PrimitiveWire.create` 扩展
- 坐标是「建议布局」，实际按你的板框调，校验只看电气连接不看美观

## License

MIT。硬件设计参考不构成任何形式的保证，投板前请自行复核。
