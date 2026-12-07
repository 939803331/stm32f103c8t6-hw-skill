# BOOT0 与 SWD 调试口

这两个部分是最容易被「抄漏」的——因为它们不像电源那样显眼，但漏了就是整批板子报废。

## 1. BOOT0（Pin 44）

### 启动模式

| BOOT0 | BOOT1 (PB2) | 启动区 | 典型用途 |
|---|---|---|---|
| 0 | x | **主 Flash** | 正常运行（默认） |
| 1 | 0 | SRAM | 调试 RAM 程序 |
| 1 | 1 | 系统存储器 | **串口 ISP 下载** |

### 标准电路

```
                    ┌── BOOT0 (44)
                    │
      GND ── 10kΩ ──┤          ← 默认下拉：从 Flash 启动
                    │
      +3V3 ─[跳线/拨码]─┘      ← 短接时进 ISP 下载模式
```

- **BOOT0 10kΩ 下拉到 GND 是硬性要求。** F103 的 BOOT0 没有可靠内部下拉，
  悬空时受漏电流/干扰影响，会出现「新板能跑、量产偶尔不跑」。
- 下载方式建议用 SWD（不用动跳线）；只有产线 ISP 烧录才需要跳线。
- PB2/BOOT1 建议也加 10kΩ 下拉，避免 BOOT0 误为 1 时进未知模式。

### 反面案例

> 「我把 BOOT0 直接接地了，为什么还要电阻？」
> 直连能用，但产线 ISP 烧录时你必须飞线。加个 10k + 2pin 排针，代价 2 分钱，
> 换来的是以后能一键进 ISP。

## 2. SWD 调试口

### 引脚

| 信号 | 芯片引脚 | 方向 | 说明 |
|---|---|---|---|
| SWDIO | PA13 (34) | 双向 | 复位后默认启用，内部上拉 |
| SWCLK | PA14 (37) | 输入 | 复位后默认启用，内部下拉 |
| GND | — | — | **必须共地**，否则连不上 |
| 3V3 | — | — | 给调试器检测目标电压（可选但推荐） |
| NRST | 7 | 输入 | 可选，用于 connect under reset |

### 推荐接口：4 pin（3V3 / SWDIO / SWCLK / GND）

```
 1  3V3
 2  SWDIO  ← PA13
 3  SWCLK  ← PA14
 4  GND
```

> ST-Link / DAP-Link 的 20pin 排线里就有这 4 根，接 4pin 足够。
> 若经常遇到「连不上、需要按复位」，再加第 5 根 NRST，用 connect under reset。

### 可选保护

| 元件 | 位置 | 值 | 作用 |
|---|---|---|---|
| 串联电阻 | SWDIO / SWCLK | 22~100Ω | 抑制振铃（走线长时才需要） |
| 下拉电阻 | SWCLK | 10kΩ | 防悬空误入调试态（可选） |
| ESD 管 | 两线 | — | 排针外露、易碰手时加 |

**不要串大电阻（>470Ω）**——SWD 时钟最高可到 4MHz 以上，串太大会连不上。

### 保留 SWD 的同时释放 PB3/PB4/PA15

```c
// 关闭 JTAG，保留 SWD
RCC_APB2PeriphClockCmd(RCC_APB2Periph_AFIO, ENABLE);
GPIO_PinRemapConfig(GPIO_Remap_SWJ_JTAGDisable, ENABLE);  // SWJ_CFG = 010
```

设完之后 PB3(JTDO)、PB4(NJTRST)、PA15(JTDI) 才能当普通 IO。
**注意：一旦设成 `GPIO_Remap_SWJ_Disable`（完全关 SWD），SWD 就再也连不上，
只能靠 BOOT0=1 进 ISP 或用 connect under reset 救回来。** 别手滑。

## 3. 一键排查「连不上调试器」

按顺序查：

1. 目标板有没有供电？量 3.3V（不是看灯）
2. GND 是否真的共地？（最常见：只接了 4pin 里的 3 根）
3. PA13/PA14 有没有被程序改作普通 IO 或复用？
4. 有没有把 SWD 完全关掉（`SWJ_Disable`）？
5. 芯片是否处于低功耗（Stop/Standby）？→ 用 connect under reset
6. BOOT0 是否被拉高（进了 ISP）？→ 拉低重试
7. 排线是否超过 20cm？→ 降到 1MHz 以下试
8. 芯片是否真的焊好？（LQFP48 的 34/37 脚虚焊极难看出，补焊一遍）
