#!/usr/bin/env node
/**
 * make-core-only.mjs — 从完整样例 design.json 派生"纯 STM32 核心板"精简版
 *
 * 去掉与 MCU 无关的三块（Type-A 取电、AMS1117 LDO、nRF24L01），
 * 重新排布剩余电路：器件按功能成组、信号线统一短引线 + 网络名、电源统一用符号，
 * 让网络名文字成列对齐、不压元件、不互相重叠。
 *
 * 布局原则（改坐标前先看）：
 *   - MCU 左右各留 ≥110 单位给长引脚名（PC13-TAMPER-RTC 这类），元件不得侵入
 *   - 信号引线统一 30 单位，同类网络引线起点在同一条水平线上
 *   - 电源符号贴着引脚端点（3V3 上=0 下=180 左=270 右=90；GND 下=0 上=180 左=90 右=270）
 *   - 相邻电源脚符号错开 ≥10 单位，避免符号外框相接
 *
 * 用法:
 *   node tools/make-core-only.mjs
 *   → assets/reference-designs/rx-usb/design-core-only.json
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const IN = resolve('assets/reference-designs/rx-usb/design.json');
const OUT = resolve('assets/reference-designs/rx-usb/design-core-only.json');

const base = JSON.parse(readFileSync(IN, 'utf8'));

/* ---------- 1. 保留的器件与新坐标（y 向上，A4 1170×825） ---------- */

const LAYOUT = {
  U3: [560, 420],

  // 去耦：MCU 正上方一排
  C8: [470, 690],
  C9: [520, 690],
  C10: [570, 690],
  C11: [620, 690],

  // 晶振：左下独立块
  X1: [200, 380],
  C15: [150, 320],
  C16: [250, 320],

  // 复位：左中
  R8: [330, 540],
  C5: [370, 540],
  SW1: [300, 470],

  // BOOT1：左下
  R9: [330, 330],

  // BOOT0：右上
  R10: [900, 600],
  H2: [960, 570],

  // SWD：右侧
  H3: [940, 450],
};

// 少数器件的型号文字原本是竖排（跟着元件旋转），这里强制横排并挪到元件外侧
const LABEL_OVERRIDE = {
  SW1: { Name: { x: 300, y: 412, rotation: 0 } },
  H2: { Name: { x: 960, y: 605, rotation: 0 } },
  H3: { Name: { x: 940, y: 398, rotation: 0 } },
  X1: { Name: { x: 200, y: 432, rotation: 0 } },
};

const parts = base.parts
  .filter((p) => LAYOUT[p.designator])
  .map((p) => {
    const [x, y] = LAYOUT[p.designator];
    const dx = x - p.x;
    const dy = y - p.y;
    const override = LABEL_OVERRIDE[p.designator] || {};
    return {
      ...p,
      x,
      y,
      labels: (p.labels || []).map((l) => {
        const o = override[l.key];
        if (o) return { ...l, ...o };
        return {
          ...l,
          x: l.x === null || l.x === undefined ? l.x : l.x + dx,
          y: l.y === null || l.y === undefined ? l.y : l.y + dy,
        };
      }),
    };
  });

/* ---------- 2. 电源符号 ---------- */
const P = (net, x, y, side) => {
  const isGnd = /GND/.test(net);
  const map = isGnd
    ? { up: 180, down: 0, left: 90, right: 270 }
    : { up: 0, down: 180, left: 270, right: 90 };
  return { net, x, y, rotation: map[side], mirror: false };
};

const netflags = [
  // 去耦组：每个电容上端 3V3、下端 GND
  P('3V3', 470, 710, 'up'), P('GND', 470, 670, 'down'),
  P('3V3', 520, 710, 'up'), P('GND', 520, 670, 'down'),
  P('3V3', 570, 710, 'up'), P('GND', 570, 670, 'down'),
  P('3V3', 620, 710, 'up'), P('GND', 620, 670, 'down'),

  // MCU 左列电源脚（相邻脚的符号在 x 方向错开 20）
  P('3V3', 455, 535, 'left'),  // VBAT
  P('3V3', 435, 455, 'left'),  // VDDA
  P('GND', 455, 465, 'left'),  // VSSA
  P('3V3', 435, 305, 'left'),  // VDD_1
  P('GND', 455, 315, 'left'),  // VSS_1

  // MCU 右列电源脚
  P('3V3', 675, 415, 'right'), // VDD_2
  P('GND', 655, 405, 'right'), // VSS_2
  P('3V3', 675, 535, 'right'), // VDD_3
  P('GND', 655, 525, 'right'), // VSS_3

  // 晶振组
  P('GND', 230, 350, 'down'),  // X1.2
  P('GND', 170, 410, 'up'),    // X1.4
  P('GND', 150, 305, 'down'),  // C15.1
  P('GND', 250, 305, 'down'),  // C16.1

  // 复位组
  P('3V3', 330, 560, 'up'),    // R8.2
  P('GND', 370, 575, 'down'),  // C5.2
  P('GND', 300, 440, 'down'),  // SW1.1

  // BOOT1 / BOOT0
  P('GND', 330, 310, 'down'),  // R9.1
  P('GND', 900, 580, 'down'),  // R10.1
  P('3V3', 965, 530, 'down'),  // H2.2

  // SWD 排针不接电源符号，统一走阶梯引线 + 网络名（4 个脚间距只有 10，符号会压在一起）
];

/* ---------- 3. 导线 ---------- */
const W = (net, pts) => ({ net, line: pts, lineWidth: null });

const wires = [
  // MCU 信号脚：统一 30 单位引线，名字成列
  W('OSC_IN', [475, 495, 445, 495]),
  W('OSC_OUT', [475, 485, 445, 485]),
  W('NRST', [475, 475, 445, 475]),
  W('BOOT1', [475, 345, 445, 345]),
  W('SWDIO', [645, 395, 700, 395]),
  W('SWCLK', [645, 425, 700, 425]),
  W('BOOT0', [645, 495, 700, 495]),

  // MCU 电源脚引线
  W('3V3', [475, 535, 455, 535]),
  W('3V3', [475, 455, 435, 455]),
  W('GND', [475, 465, 455, 465]),
  W('3V3', [475, 305, 435, 305]),
  W('GND', [475, 315, 455, 315]),
  W('3V3', [645, 415, 675, 415]),
  W('GND', [645, 405, 655, 405]),
  W('3V3', [645, 535, 675, 535]),
  W('GND', [645, 525, 655, 525]),

  // 晶振组内部接线
  W('OSC_IN', [170, 370, 150, 370, 150, 335]),
  W('OSC_OUT', [230, 390, 250, 390, 250, 335]),
  W('GND', [230, 370, 230, 350]),
  W('GND', [170, 390, 170, 410]),

  // 复位组：三器件各自短引线带 NRST，靠网络名连通
  W('NRST', [330, 520, 330, 490]),
  W('NRST', [370, 520, 370, 490]),
  W('NRST', [300, 500, 300, 530]),
  W('GND', [370, 560, 370, 575]),

  // BOOT1
  W('BOOT1', [330, 350, 330, 380]),

  // BOOT0
  W('BOOT0', [900, 620, 900, 650]),
  W('BOOT0', [955, 550, 930, 550]),
  W('3V3', [965, 550, 965, 530]),

  // SWD：四条阶梯引线，端点错开 20/15，网络名不叠字
  W('3V3', [920, 465, 875, 465]),
  W('SWDIO', [920, 455, 860, 455]),
  W('SWCLK', [920, 445, 875, 445]),
  W('GND', [920, 435, 860, 435]),
];

/* ---------- 4. 文本注释（标题避开元件与符号） ---------- */

const texts = [
  { x: 560, y: 800, content: 'STM32F103C8T6 最小系统', fontSize: 32, alignMode: 4 },
  { x: 545, y: 752, content: '电源去耦', fontSize: 26, alignMode: 4 },
  { x: 330, y: 620, content: '复位电路', fontSize: 26, alignMode: 4 },
  { x: 200, y: 265, content: '晶振电路', fontSize: 26, alignMode: 4 },
  { x: 900, y: 700, content: 'BOOT 模式选择', fontSize: 26, alignMode: 4 },
  { x: 872, y: 500, content: 'SWD 下载接口', fontSize: 24, alignMode: 4 },
];

/* ---------- 5. 组装 ---------- */

const design = {
  schema: 'stm32-hw-skill/reference-design@1',
  name: 'STM32F103C8T6_CORE_ONLY',
  description: 'STM32F103C8T6 最小系统（4 路去耦 + 8MHz HSE + 复位 + BOOT0/1 + SWD），去掉 USB 取电 / AMS1117 LDO / nRF24L01',
  derivedFrom: 'rx-usb/design.json',
  source: base.source,
  stats: {
    parts: parts.length,
    netflags: netflags.length,
    wires: wires.length,
    texts: texts.length,
  },
  parts,
  frame: base.frame || null,
  netflags,
  wires,
  texts,
  polygons: [],
  nets: {},
};

writeFileSync(OUT, JSON.stringify(design, null, 2), 'utf8');

console.log(`✔ 精简版生成：${parts.length} 器件 / ${netflags.length} 电源符号 / ${wires.length} 导线 / ${texts.length} 文本`);
console.log('  器件:', parts.map((p) => `${p.designator}(${p.x},${p.y})`).join(' '));
console.log('→', OUT);
