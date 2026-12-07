# STM32F103C8T6 引脚表（LQFP-48）

> 型号：STM32F103C8T6 / C8T6TR，LQFP-48，Flash 64KB，RAM 20KB，Cortex-M3 @72MHz
> 本表按 **引脚号** 排序，方便对照原理图符号和封装。
> 备选功能仅列常见项；完整复用矩阵以 ST 数据手册 **DS5319 Table 5** 为准。

## 图例

- **必接** = 电气上必须连接，悬空会导致不启动 / 不稳定
- **推荐** = 工程实践上强烈建议这样接
- `AF` = 复用功能（需在代码里配置）

## 全表

| Pin | 名称 | 常用复用功能 | 建议用途 | 注意 |
|----|------|------------|---------|------|
| 1 | VBAT | — | 接 3.3V；有纽扣电池时经二极管接电池 | **必接**。悬空会导致备份域异常、偶发不启动 |
| 2 | PC13 | TAMPER-RTC | 低速按键 / LED | 驱动弱：**≤2MHz、负载 ≤30pF、同一时刻只能有一个作输出**。别用它驱动大电流 |
| 3 | PC14 | OSC32_IN | LSE 晶振 32.768kHz 输入端 | 不用 RTC 时可作普通 IO，但驱动能力同 PC13 |
| 4 | PC15 | OSC32_OUT | LSE 晶振 32.768kHz 输出端 | 同上；PC14/PC15 作 IO 时不能同时用 LSE |
| 5 | PD0 | OSC_IN | **HSE 晶振输入** | 不用外部晶振时可接 4~16MHz 外部时钟源 |
| 6 | PD1 | OSC_OUT | **HSE 晶振输出** | 接外部时钟源时此脚悬空 |
| 7 | NRST | — | **10kΩ 上拉 + 100nF 到 GND**，可选复位按键 | 内部已有弱上拉，但外部上拉更快退出复位；100nF 抗干扰 |
| 8 | VSSA | — | 接 GND | **必接**。即使不用 ADC 也必须接，否则可能不启动 |
| 9 | VDDA | — | 3.3V 经磁珠/0Ω 隔离，100nF + 1µF 就近滤波 | **必接**。直连 3.3V 会让 ADC 精度劣化 |
| 10 | PA0 | WKUP / USART2_CTS / ADC_IN0 / TIM2_CH1 | 唤醒键、ADC0、编码器 | WKUP 高电平可唤醒待机 |
| 11 | PA1 | USART2_RTS / ADC_IN1 / TIM2_CH2 | ADC1 | |
| 12 | PA2 | USART2_TX / ADC_IN2 / TIM2_CH3 | 串口2 TX | |
| 13 | PA3 | USART2_RX / ADC_IN3 / TIM2_CH4 | 串口2 RX | |
| 14 | PA4 | SPI1_NSS / USART2_CK / ADC_IN4 | SPI 片选、DAC(无) | |
| 15 | PA5 | SPI1_SCK / ADC_IN5 | SPI 时钟 | |
| 16 | PA6 | SPI1_MISO / ADC_IN6 / TIM3_CH1 | SPI MISO、PWM | |
| 17 | PA7 | SPI1_MOSI / ADC_IN7 / TIM3_CH2 | SPI MOSI、PWM | |
| 18 | PB0 | ADC_IN8 / TIM3_CH3 | ADC、PWM | |
| 19 | PB1 | ADC_IN9 / TIM3_CH4 | ADC、PWM | |
| 20 | PB2 | BOOT1 | 10kΩ 下拉到 GND（推荐） | BOOT0=0 时可作普通 IO；BOOT0=1 且 BOOT1=0 才进 SRAM 启动 |
| 21 | PB10 | I2C2_SCL / USART3_TX | I2C2 / 串口3 | 需外部上拉 4.7k |
| 22 | PB11 | I2C2_SDA / USART3_RX | I2C2 / 串口3 | 需外部上拉 4.7k |
| 23 | VSS_1 | — | 接 GND | 与 35、47 一起构成地网络 |
| 24 | VDD_1 | — | 3.3V + **独立 100nF** | **必接** |
| 25 | PB12 | SPI2_NSS / I2C2_SMBA / USART3_CK / TIM1_BKIN | SPI2 片选 | |
| 26 | PB13 | SPI2_SCK / USART3_CTS / TIM1_CH1N | SPI2 时钟 | |
| 27 | PB14 | SPI2_MISO / USART3_RTS / TIM1_CH2N | SPI2 MISO | |
| 28 | PB15 | SPI2_MOSI / TIM1_CH3N | SPI2 MOSI | |
| 29 | PA8 | USART1_CK / TIM1_CH1 / MCO | PWM、MCO 输出时钟 | MCO 可给外部器件供时钟 |
| 30 | PA9 | USART1_TX / TIM1_CH2 | **串口1 TX（下载/日志）** | 常用作 ISP 下载口 |
| 31 | PA10 | USART1_RX / TIM1_CH3 | **串口1 RX** | |
| 32 | PA11 | USART1_CTS / CAN_RX / USB_DM / TIM1_CH4 | USB D− / CAN_RX | USB 时建议加 ESD 管 |
| 33 | PA12 | USART1_RTS / CAN_TX / USB_DP / TIM1_ETR | USB D+ / CAN_TX | **不需要外部 1.5k 上拉**，F103 内部集成，软件置 DP_PU 使能 |
| 34 | PA13 | JTMS-**SWDIO** | **调试数据线，必须引出** | 复位后默认 SWD，别占作 IO |
| 35 | VSS_2 | — | 接 GND | |
| 36 | VDD_2 | — | 3.3V + **独立 100nF** | **必接** |
| 37 | PA14 | JTCK-**SWCLK** | **调试时钟线，必须引出** | 复位后默认 SWD |
| 38 | PA15 | JTDI | 普通 IO（需关 JTAG） | 默认 JTAG 引脚，作 IO 前设 `SWJ_CFG=010`（保留 SWD） |
| 39 | PB3 | JTDO / TRACESWO | 普通 IO / SWO 跟踪（需关 JTAG） | 同上；SWO 可做 printf 单线输出 |
| 40 | PB4 | NJTRST | 普通 IO（需关 JTAG） | 同上 |
| 41 | PB5 | I2C1_SMBA / TIM3_CH2(重映射) | 普通 IO | |
| 42 | PB6 | I2C1_SCL / USART1_TX(重映射) / TIM4_CH1 | I2C1 时钟 | 需外部上拉 4.7k |
| 43 | PB7 | I2C1_SDA / USART1_RX(重映射) / TIM4_CH2 | I2C1 数据 | 需外部上拉 4.7k |
| 44 | **BOOT0** | — | **10kΩ 下拉到 GND**；串口下载时用 2pin 跳线接 3.3V | **必接下拉**。悬空 = 偶发不进 Flash 的头号原因 |
| 45 | PB8 | TIM4_CH3 / I2C1_SCL(重映射) / CAN_RX(重映射) | PWM | |
| 46 | PB9 | TIM4_CH4 / I2C1_SDA(重映射) / CAN_TX(重映射) | PWM | |
| 47 | VSS_3 | — | 接 GND | |
| 48 | VDD_3 | — | 3.3V + **独立 100nF** | **必接** |

## 电源脚汇总（最容易漏）

| 类别 | 引脚 | 数量 |
|---|---|---|
| VDD | 24, 36, 48 | 3 |
| VSS | 23, 35, 47 | 3 |
| VDDA | 9 | 1 |
| VSSA | 8 | 1 |
| VBAT | 1 | 1 |
| BOOT0 | 44 | 1 |
| NRST | 7 | 1 |

**共 11 个电源/特殊脚，全部必接。** 画完图先数一遍这 11 个脚有没有落空。

## IO 资源账

可用 GPIO：37 个（48 − 11 电源 − 0，其中 PA13/PA14 被 SWD 占用则为 35 个）。
若关闭 JTAG 保留 SWD，PB3/PB4/PA15 可释放出 3 个 → 实际最多 38 个可用 IO。

## 常见误判

| 现象 | 原因 |
|---|---|
| 上电不启动，量 3.3V 正常 | VBAT 或 VSSA 悬空 |
| 偶尔能跑，偶尔死 | BOOT0 悬空 / NRST 无 100nF |
| ADC 读数抖动 ±20LSB | VDDA 直接接数字 3.3V，未隔离滤波 |
| PB3/PB4 读永远 0 | 没关 JTAG（`AFIO->MAPR` 的 SWJ_CFG） |
| USB 枚举失败 | 用了 HSI（内部 RC）而非 HSE |
| 晶振不起振 | 负载电容算错 / 晶振下方走了线 |
