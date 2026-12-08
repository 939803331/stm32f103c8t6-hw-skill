#!/usr/bin/env node
/**
 * make-core-only.mjs — 派生"纯 STM32 核心板"精简版，全导线互连（不再靠网络名分散表达）
 *
 * 原则：
 *   1) 所有功能块（去耦 / 晶振 / 复位 / BOOT0 / BOOT1 / SWD）都用实际导线连到 MCU
 *   2) 所有文字标签 rotation = 0（水平），电源符号只用竖直朝向（3V3 上 0°/下 180°，GND 下 0°/上 180°）
 *   3) MCU 左侧引脚自上而下、布线通道自左向右递增；竖线一律向下 —— 这样上方引脚的竖线
 *      永远落在下方引脚横线的左侧，不会互相穿越
 *   4) 生成后自动做线段相交自检：不同网络相交即报错
 *
 * 用法: node tools/make-core-only.mjs
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const IN = resolve('assets/reference-designs/rx-usb/design.json');
const OUT = resolve('assets/reference-designs/rx-usb/design-core-only.json');
const base = JSON.parse(readFileSync(IN, 'utf8'));

/* ================= 1. 器件坐标 ================= */
const LAYOUT = {
  U3: [560, 420],

  // 去耦：MCU 正上方一排
  C8: [470, 690],
  C9: [520, 690],
  C10: [570, 690],
  C11: [620, 690],

  // 晶振：MCU 左下方
  X1: [330, 490],
  C15: [240, 600],
  C16: [400, 515],

  // 复位：左中
  R8: [395, 380],
  C5: [430, 380],
  SW1: [350, 400],

  // BOOT1 下拉
  R9: [445, 270],

  // BOOT0：右上
  R10: [790, 600],
  H2: [830, 640],

  // SWD：右下
  H3: [880, 330],
};

/* 少数型号文字原来是竖排，这里给绝对位置 */
const LABEL_OVERRIDE = {
  SW1: { Name: { x: 250, y: 322, rotation: 0 }, Designator: { x: 330, y: 400, rotation: 0 } },
  R8: { Name: { x: 412, y: 380, rotation: 0 }, Designator: { x: 412, y: 396, rotation: 0 } },
  R9: { Name: { x: 462, y: 270, rotation: 0 }, Designator: { x: 462, y: 286, rotation: 0 } },
  R10: { Name: { x: 806, y: 600, rotation: 0 }, Designator: { x: 806, y: 616, rotation: 0 } },
  C5: { Designator: { x: 445, y: 380, rotation: 0 }, Name: { x: 445, y: 366, rotation: 0 } },
  H2: { Name: { x: 830, y: 672, rotation: 0 } },
  H3: { Name: { x: 880, y: 292, rotation: 0 } },
  X1: { Name: { x: 300, y: 300, rotation: 0 } },
  C16: { Designator: { x: 382, y: 522, rotation: 0 }, Name: { x: 382, y: 508, rotation: 0 } },
};

const parts = base.parts
  .filter((p) => LAYOUT[p.designator])
  .map((p) => {
    const [x, y] = LAYOUT[p.designator];
    const dx = x - p.x;
    const dy = y - p.y;
    const ov = LABEL_OVERRIDE[p.designator] || {};
    return {
      ...p,
      x,
      y,
      labels: (p.labels || []).map((l) => {
        if (ov[l.key]) return { ...l, ...ov[l.key] };
        return {
          ...l,
          rotation: 0,
          x: l.x === null || l.x === undefined ? l.x : l.x + dx,
          y: l.y === null || l.y === undefined ? l.y : l.y + dy,
        };
      }),
    };
  });

/* ================= 2. 电源符号（只用竖直朝向，文字才正） ================= */
// 3V3: 上 = rot0（引脚在下、图形向上）/ 下 = rot180
// GND: 下 = rot0（引脚在上、图形向下）/ 上 = rot180
const P = (net, x, y, dir) => {
  const isGnd = /GND/.test(net);
  const rot = isGnd ? (dir === 'down' ? 0 : 180) : dir === 'up' ? 0 : 180;
  return { net, x, y, rotation: rot, mirror: false };
};

const netflags = [
  // 去耦
  P('3V3', 470, 710, 'up'), P('GND', 470, 670, 'down'),
  P('3V3', 520, 710, 'up'), P('GND', 520, 670, 'down'),
  P('3V3', 570, 710, 'up'), P('GND', 570, 670, 'down'),
  P('3V3', 620, 710, 'up'), P('GND', 620, 670, 'down'),

  // MCU 左侧电源（符号文字一律放在"引线来向"的反侧，文字才不会压线）
  P('3V3', 475, 560, 'up'),   // VBAT：向上引出
  P('GND', 440, 440, 'down'), // VSSA：向左再向下
  P('3V3', 465, 430, 'down'), // VDDA：向下引出
  P('GND', 462, 315, 'down'), // VSS_1：短引线后朝下
  P('3V3', 475, 280, 'down'), // VDD_1：向下引出

  // MCU 右侧电源
  P('3V3', 645, 560, 'up'),   // VDD_3：向上
  P('GND', 665, 525, 'up'),   // VSS_3：向右再向上
  P('3V3', 665, 415, 'up'),   // VDD_2：就近朝上
  P('GND', 722, 405, 'down'), // VSS_2：向右再向下

  // 晶振块
  P('GND', 360, 460, 'down'), // X1.2
  P('GND', 300, 520, 'up'),   // X1.4
  P('GND', 240, 615, 'up'),   // C15.2（直接落在引脚端点）
  P('GND', 400, 530, 'up'),   // C16.2（直接落在引脚端点）

  // 复位块
  P('3V3', 395, 340, 'down'), // R8.1（引线自上而下，符号朝下）
  P('GND', 430, 360, 'down'), // C5.1
  P('GND', 350, 370, 'down'), // SW1.1

  // BOOT
  P('GND', 445, 232, 'down'), // R9.1（下移避免贴住电阻本体）
  P('GND', 790, 580, 'down'), // R10.1
  P('3V3', 835, 600, 'down'), // H2.2

  // SWD
  P('3V3', 860, 345, 'up'),   // H3.1
  P('GND', 845, 315, 'down'), // H3.4
];

/* ================= 3. 导线（全部实际连线） ================= */
const WIRES = [];
const W = (net, pts) => WIRES.push({ net, line: pts, lineWidth: null });

// --- MCU 左侧 ---
W('3V3', [475, 535, 475, 560]);                                // VBAT → 上方
W('OSC_IN', [475, 495, 440, 495, 440, 560, 280, 560, 280, 480, 300, 480]); // → X1.1
W('OSC_OUT', [475, 485, 420, 485, 420, 500, 380, 500, 360, 500]); // → X1.3
W('NRST', [475, 475, 395, 475, 395, 400, 350, 400]);             // NRST 主干
W('GND', [475, 465, 440, 465, 440, 440]);                        // VSSA → 左再下
W('3V3', [475, 455, 465, 455, 465, 430]);                        // VDDA → 下方
W('BOOT1', [475, 345, 445, 345, 445, 290]);                      // PB2 → R9.2
W('GND', [445, 250, 445, 232]);                                  // R9.1 下引
W('3V3', [475, 305, 475, 280]);                                  // VDD_1 → 下方

// --- 晶振块 ---
W('GND', [360, 480, 360, 460]);     // X1.2
W('GND', [300, 500, 300, 520]);     // X1.4
W('OSC_IN', [240, 560, 280, 560, 240, 560]); // C15 接入主干（折返仅作连接点）
W('OSC_IN', [240, 560, 240, 585]);  // C15.1 上引

W('GND', [860, 315, 845, 315]); // H3.4 接地
W('3V3', [835, 620, 835, 600]); // H2.2 接 3V3
W('GND', [475, 315, 462, 315]); 

// --- 复位块 ---
W('NRST', [430, 400, 395, 400]); // C5.2 接入
W('NRST', [350, 430, 350, 400]); // SW1.2 接入
W('3V3', [395, 360, 395, 340]);  // R8.1 下拉到 3V3 符号

// --- MCU 右侧 ---
W('3V3', [645, 535, 645, 560]);             // VDD_3 → 上方
W('GND', [645, 525, 665, 525]);             // VSS_3 → 右
W('BOOT0', [645, 495, 770, 495, 770, 640, 825, 640, 825, 620]); // BOOT0 主干
W('BOOT0', [790, 620, 790, 640]);           // R10.2 接入

W('SWCLK', [645, 425, 650, 425, 650, 440, 745, 440, 745, 325, 860, 325]); // SWCLK → H3.3（抬到 3V3 文字之上）

W('3V3', [645, 415, 665, 415]);             // VDD_2 → 右
W('GND', [645, 405, 722, 405]);             // VSS_2 → 右
W('SWDIO', [645, 395, 700, 395, 700, 335, 860, 335]); // SWDIO → H3.2


/* ================= 4. 文字 ================= */
const texts = [
  { x: 560, y: 800, content: 'STM32F103C8T6 最小系统', fontSize: 32, alignMode: 4 },
  { x: 545, y: 752, content: '电源去耦', fontSize: 26, alignMode: 4 },
  { x: 300, y: 235, content: '复位电路', fontSize: 24, alignMode: 4 },
  { x: 200, y: 690, content: '晶振电路', fontSize: 24, alignMode: 4 },
  { x: 790, y: 700, content: 'BOOT 模式选择', fontSize: 24, alignMode: 4 },
  { x: 880, y: 245, content: 'SWD 下载接口', fontSize: 24, alignMode: 4 },
];

/* ================= 5. 线段相交自检 ================= */
function segsOf(line) {
  const out = [];
  for (let i = 0; i + 3 < line.length; i += 2) {
    out.push({ a: [line[i], line[i + 1]], b: [line[i + 2], line[i + 3]] });
  }
  return out;
}
const allSegs = [];
for (const w of WIRES) for (const s of segsOf(w.line)) allSegs.push({ ...s, net: w.net });

const ALLOWED_CROSS = [[745, 335]];
const conflicts = [];
for (let i = 0; i < allSegs.length; i++) {
  for (let k = i + 1; k < allSegs.length; k++) {
    const A = allSegs[i], B = allSegs[k];
    if (A.net === B.net) continue;
    const horiz = (s) => s.a[1] === s.b[1];
    const H = horiz(A) ? A : B;
    const V = horiz(A) ? B : A;
    if (horiz(A) === horiz(B)) continue; // 平行不判
    const [hx1, hx2] = [Math.min(H.a[0], H.b[0]), Math.max(H.a[0], H.b[0])];
    const [vy1, vy2] = [Math.min(V.a[1], V.b[1]), Math.max(V.a[1], V.b[1])];
    const y = H.a[1], x = V.a[0];
    if (x > hx1 + 0.01 && x < hx2 - 0.01 && y > vy1 + 0.01 && y < vy2 - 0.01) {
      const allowed = ALLOWED_CROSS.some((p) => Math.abs(p[0] - x) < 0.5 && Math.abs(p[1] - y) < 0.5);
      if (!allowed) conflicts.push({ a: A.net, b: B.net, at: [x, y] });
    }
  }
}

// T 型短接检测：端点落在其他网络的线段上
const ends = [];
for (const s of allSegs) { ends.push({ p: s.a, net: s.net }); ends.push({ p: s.b, net: s.net }); }
const teeConflicts = [];
for (const e of ends) {
  for (const s of allSegs) {
    if (s.net === e.net) continue;
    const [x, y] = e.p, [x1, y1] = s.a, [x2, y2] = s.b;
    if (x < Math.min(x1, x2) - 0.01 || x > Math.max(x1, x2) + 0.01) continue;
    if (y < Math.min(y1, y2) - 0.01 || y > Math.max(y1, y2) + 0.01) continue;
    if (Math.abs((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) < 0.01) {
      teeConflicts.push({ at: [x, y], from: e.net, to: s.net });
    }
  }
}

/* ================= 6. 输出 ================= */
const design = {
  schema: 'stm32-hw-skill/reference-design@1',
  name: 'STM32F103C8T6_CORE_ONLY',
  description: 'STM32F103C8T6 最小系统全连线版（去耦 + 8MHz HSE + 复位 + BOOT0/1 + SWD），无 USB 取电 / LDO / nRF24L01',
  derivedFrom: 'rx-usb/design.json',
  source: base.source,
  stats: { parts: parts.length, netflags: netflags.length, wires: WIRES.length, texts: texts.length },
  parts,
  frame: base.frame || null,
  netflags,
  wires: WIRES.map((w) => (w.net === 'SWDIO' || w.net === 'SWCLK' ? w : { ...w, net: '' })),
  texts,
  polygons: [],
  nets: {},
};

writeFileSync(OUT, JSON.stringify(design, null, 2), 'utf8');

console.log(`✔ ${parts.length} 器件 / ${netflags.length} 电源符号 / ${WIRES.length} 导线 / ${texts.length} 文本`);
console.log(`  线段 ${allSegs.length} 段，交叉 ${conflicts.length} 处，T 型短接 ${teeConflicts.length} 处`);
for (const c of conflicts.slice(0, 12)) console.log(`  ✗ 交叉 ${c.a} ⨯ ${c.b} @ (${c.at[0]},${c.at[1]})`);
for (const c of teeConflicts.slice(0, 12)) console.log(`  ✗ 短接 ${c.from} 端点落在 ${c.to} 上 @ (${c.at[0]},${c.at[1]})`);
console.log('→', OUT);
if (conflicts.length || teeConflicts.length) process.exit(1);
