# 实例：WS2812 灯带控制器（F103C8T6 最小系统实战）

一个完整的「从零到点亮」过程，用来说明每个决策点怎么落到具体元件和引脚。
业务部分（WS2812 驱动、按键）只是举例，重点是**核心电路怎么搬**。

## 需求

- 驱动 8 颗 WS2812（单线协议，需精确时序）
- 一路 USART1 调试串口（115200）
- 两个按键
- 5V 供电（USB 输入），板载 3.3V LDO
- 不需要 RTC、不需要 USB、不需要 CAN、不需要 ADC

## Step 0 — 决策

| 问题 | 决定 | 连带影响 |
|---|---|---|
| 内部 RC 还是外部晶振？ | **外部 8MHz HSE** | 72MHz 主频需要 PLL 倍频，HSI 精度不够跑 WS2812 时序 |
| 要 RTC？ | 不要 | VBAT 直连 3.3V；PC14/PC15 空出 |
| 要 USB？ | 不要 | PA11/PA12 留作普通 IO |
| 要 CAN？ | 不要 | 同上 |
| 要 ADC？ | 不要 | VDDA 仍接 3.3V + 滤波，但不必上基准 |

## Step 1 — 引脚分配

| 功能 | 引脚 | 说明 |
|---|---|---|
| WS2812 数据 | PA7 (17) | TIM3_CH2 做 PWM+DMA，或 SPI1_MOSI 位翻转 |
| 串口1 TX | PA9 (30) | 调试输出 |
| 串口1 RX | PA10 (31) | 收指令 |
| 按键 1 | PB0 (18) | 上拉输入 |
| 按键 2 | PB1 (19) | 上拉输入 |
| 状态灯 | PC13 (2) | 注意驱动能力弱，用 1k 限流 |
| SWD | PA13 / PA14 | 不能动 |
| 预留 | PA0–PA6, PB3/PB4（需关 JTAG）, PB5–PB15 | |

**11 个电源/特殊脚全部按标准接法，一个不改。**

## Step 2 — 元件（最小系统部分）

按 [../references/bom-minimal.md](../references/bom-minimal.md) 的 A 档 + B 档：

```
U1   STM32F103C8T6 (LQFP-48)
Y1   8MHz 无源晶振 CL=12pF  -> C1/C2 用 15pF
C3  100nF  <- VDD_1(24)
C4  100nF  <- VDD_2(36)
C5  100nF  <- VDD_3(48)
C6  4.7uF  <- 芯片级储能，靠 C3/C4/C5 中间
FB1 120R@100MHz + C8 100nF + C9 1uF  -> VDDA(9)
R1  10k    <- NRST(7) 上拉到 3V3
C7  100nF  <- NRST(7) 到 GND
R2  10k    <- BOOT0(44) 下拉到 GND
R3  10k    <- BOOT1/PB2(20) 下拉到 GND
J1  1x4 排针: 3V3 / SWDIO / SWCLK / GND
SW1 复位按键: NRST - GND
J2  1x2 跳线: BOOT0 - 3V3（ISP 烧录用）
```

业务新增：

```
U3  AMS1117-3.3 (SOT-223) + C12/C13 10uF
J3  USB Type-C（只取 5V/GND，CC 各配 5.1k 下拉）
R7/R8  10k 上拉（按键到 3V3，内部上拉也可，外部更稳）
R9  1k 限流（PC13 状态灯）
C14 100nF 每个按键并联（去抖 + 抗干扰）
```

## Step 3 — 改蓝图

复制 `assets/mcu-core.blueprint.json`，改三处：

```json
"options": {
  "hse": true,
  "lse": false,
  "usb": false,
  "can": false,
  "resetButton": true,
  "ispJumper": true,
  "vddaFilter": true,
  "boot1Pulldown": true
}
```

再在 `nets` 末尾追加业务网络（核心 12 个网络不动）：

```json
{ "name": "LED_DIN", "pins": ["U1.17"] },
{ "name": "UART1_TX", "pins": ["U1.30"] },
{ "name": "UART1_RX", "pins": ["U1.31"] },
{ "name": "KEY1", "pins": ["U1.18"] },
{ "name": "KEY2", "pins": ["U1.19"] }
```

## Step 4 — 校验

```bash
node scripts/validate-blueprint.mjs my-project.blueprint.json
```

必须全绿才继续。真实输出：

```
[PASS] PWR-01  11 个电源/特殊脚全部有网络
[PASS] PWR-02  每个 VDD 都有独立 100nF 去耦
[PASS] RST-01  NRST 有上拉到 +3V3
[PASS] RST-02  NRST 有对地电容
[PASS] BOOT-01 BOOT0 有下拉到 GND
[PASS] CLK-01  HSE 两侧各有负载电容
[PASS] DBG-01  SWDIO/SWCLK 已引到排针
[PASS] VDDA-01 VDDA 已做隔离 + 滤波
```

## Step 5 — 落原理图

```bash
node scripts/easyeda/place-mcu-core.js --blueprint my-project.blueprint.json --execute
node scripts/easyeda/place-mcu-core.js --blueprint my-project.blueprint.json --export-netlist netlist.csv
```

18 个元件摆好，照 `netlist.csv` 连线。核心 12 个网络的名字和蓝图完全一致。

## Step 6 — 画 PCB

按 [../references/pcb-layout-rules.md](../references/pcb-layout-rules.md) 的顺序：

1. U1 放板中央偏左（USB 在左边）
2. C3/C4/C5 贴到对应 VDD 脚，**背面不放**
3. Y1 + C1/C2 贴 PD0/PD1，下方挖空
4. FB1 + C8 + C9 贴 pin 9
5. R1/C7 贴 pin 7
6. R2 贴 pin 44
7. J1 靠板右边，远离 Y1
8. AMS1117 靠 USB 口，注意散热铺铜

## Step 7 — 出板前自检

用 [../references/porting-checklist.md](../references/porting-checklist.md)，40 项。至少确认：

- 11 个电源脚全连
- 3 个 100nF 各自独立
- 晶振下方无铜
- BOOT0 有 10k 下拉

## Step 8 — 上电验证（关键顺序，别跳）

```bash
# 1. 不焊 MCU，先量 3V3 对地不短路
# 2. 上电，量 3V3 = 3.28V 左右
# 3. 焊 MCU，再量一次 3V3（不塌陷）
# 4. 量 NRST ≈ 3.3V
# 5. 量 BOOT0 ≈ 0V
# 6. 频率计测 PD1 = 8MHz（或示波器看正弦）
```

## Step 9 — 软件验证

```c
// main.c 片段：确认时钟真的跑到了 72MHz
#include "stm32f10x.h"

void SystemClock_Config(void) {
    RCC_OscInitTypeDef osc = {0};
    RCC_ClkInitTypeDef clk = {0};

    osc.OscillatorType = RCC_OSCILLATORTYPE_HSE;
    osc.HSEState = RCC_HSE_ON;
    osc.HSEPredivValue = RCC_HSE_PREDIV_DIV1;
    osc.PLL.PLLState = RCC_PLL_ON;
    osc.PLL.PLLSource = RCC_PLLSOURCE_HSE;
    osc.PLL.PLLMUL = RCC_PLL_MUL9;          // 8MHz * 9 = 72MHz
    HAL_RCC_OscConfig(&osc);

    clk.ClockType = RCC_CLOCKTYPE_HCLK | RCC_CLOCKTYPE_SYSCLK
                  | RCC_CLOCKTYPE_PCLK1 | RCC_CLOCKTYPE_PCLK2;
    clk.SYSCLKSource = RCC_SYSCLKSOURCE_PLLCLK;
    clk.AHBCLKDivider = RCC_SYSCLK_DIV1;
    clk.APBCLK1Divider = RCC_HCLK_DIV2;     // 36MHz, 上限
    clk.APBCLK2Divider = RCC_HCLK_DIV1;     // 72MHz
    HAL_RCC_ClockConfig(&clk, FLASH_LATENCY_2);  // 48-72MHz 必须 2 等待
}

int main(void) {
    HAL_Init();
    SystemClock_Config();

    // 打印实际频率：应该是 72000000
    printf("SYSCLK = %lu Hz\r\n", (uint32_t)HAL_RCC_GetSysClockFreq());

    // PA5 点灯（很多板子有板载 LED）
    __HAL_RCC_GPIOA_CLK_ENABLE();
    GPIO_InitTypeDef g = {0};
    g.Pin = GPIO_PIN_5; g.Mode = GPIO_MODE_OUTPUT_PP; g.Speed = GPIO_SPEED_FREQ_LOW;
    HAL_GPIO_Init(GPIOA, &g);

    while (1) {
        HAL_GPIO_TogglePin(GPIOA, GPIO_PIN_5);
        HAL_Delay(500);
    }
}
```

如果 `printf` 打出 8000000 而不是 72000000，说明 HSE 没起振、自动降级到 HSI ——
回头查负载电容（`C = 2 × (CL − Cstray)`）和晶振下方有没有走线。

## 这个实例省了多少事

| 环节 | 从零画 | 用这个技能 |
|---|---|---|
| 查引脚表、确认电源脚 | 20 min | 0（表已在） |
| 抄最小系统 | 30 min | 5 min（摆件自动） |
| 核去耦/BOOT0/SWD | 10 min（还容易漏） | 1 min（脚本校验） |
| PCB 布局参考 | 30 min | 5 min（规则清单） |
| **合计** | **~90 min** | **~15 min** |
