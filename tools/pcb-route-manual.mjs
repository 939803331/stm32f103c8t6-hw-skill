#!/usr/bin/env node
/**
 * pcb-route-manual.mjs — 模拟手工布线（逐条规划，避开焊盘与先前的走线）
 *
 * 每条线的路径都按当前焊盘位置手工推算：
 *   - 电源 3V3：0.5mm（19.7mil）；信号：0.254mm（10mil）
 *   - 先布电源主干与晶振，再布 SWD / NRST / BOOT，GND 靠铺铜
 *   - 走线顺序即障碍顺序：后布的线自动绕开先布的线
 *
 * 坐标以 U3 中心为原点（mil），写入时平移到实际坐标。
 */

const exec = async (code) => {
  const r = await fetch('http://localhost:49620/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return r.json();
};

const W33 = 19.7; // 0.5mm
const WS = 10;    // 0.254mm

/* 全部路径：坐标以 U3 中心为原点 */
const R = [
  // ① 3V3：电容紧贴 VDD 引脚，电源先过电容再进 MCU
  ['3V3', W33, [[240.6, 108], [167.3, 108.2]]],                              // C8 → VDD_1
  ['3V3', W33, [[-108, 240.6], [-108.3, 167.3]]],                            // C9 → VDD_2
  ['3V3', W33, [[-240.7, -108], [-167.4, -108.3]]],                          // C10 → VDD_3
  ['3V3', W33, [[49, -240.7], [49.2, -167.4]]],                              // C11 → VDDA
  ['3V3', W33, [[49, -240.7], [49, -260], [-130, -260], [-130, -200], [-108.3, -200], [-108.3, -167.4]]], // C11 → VBAT
  ['3V3', W33, [[-350, -29], [-350, -60], [-240.7, -60], [-240.7, -108]]],   // H2 → C10
  ['3V3', W33, [[-240.7, -108], [-270, -108], [-270, 240.6], [-108, 240.6]]],// C10 → C9 主干
  ['3V3', W33, [[-108, 240.6], [240.6, 240.6], [240.6, 108]]],               // C9 → C8 主干
  ['3V3', W33, [[-108, 240.6], [-108, 340], [100, 340], [100, 380], [50, 380]]], // C9 → H3
  ['3V3', W33, [[49, -240.7], [49, -350], [-150, -350], [-150, -379.4]]],    // C11 → R8

  // ② 晶振（高频，先走且走直线）
  ['$1N2177', WS, [[-29.6, -167.4], [-29.6, -474.5], [-43.3, -474.5]]],      // U3 → X1
  ['$1N2177', WS, [[-43.3, -474.5], [-43.3, -470], [-92.5, -470]]],          // X1 → C15
  ['$1N2178', WS, [[-9.9, -167.4], [-9.9, -405.6], [43.3, -405.6]]],         // U3 → X1
  ['$1N2178', WS, [[43.3, -405.6], [112.4, -405.6], [112.4, -440]]],         // X1 → C16

  // ③ SWD（从 U3 上边/左边直上）
  ['SWDIO', WS, [[-68.9, 167.3], [-68.9, 380], [-50, 380]]],
  ['SWCLK', WS, [[-167.4, 108.2], [-167.4, 380], [-150, 380]]],

  // ④ NRST（左绕避开 C11）
  ['$1N2179', WS, [[9.8, -167.4], [9.8, -220], [-150, -220], [-150, -300.7]]],
  ['$1N2179', WS, [[-150, -300.7], [-150, -270], [120, -270], [120, -300.7]]],
  ['$1N2179', WS, [[120, -300.7], [120, -290], [-190, -290], [-190, -400], [-214, -400]]],

  // ⑤ BOOT
  ['$1N2193', WS, [[-167.4, -29.6], [-250, -29]]],
  ['$1N2193', WS, [[-250, -29], [-250, -190.7], [-200, -190.7]]],
  ['$1N2182', WS, [[167.3, 29.5], [250.6, 29.5]]],
];

/* 读 U3 中心（用首焊盘 + 已知偏移） */
const rd = await exec(`
const cs = await eda.pcb_PrimitiveComponent.getAll();
const u3 = cs.find(c => c.getState_Designator() === 'U3');
const p = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(u3.getState_PrimitiveId());
return JSON.stringify({ x: p[0].getState_X() + 108.3, y: p[0].getState_Y() + 167.4 });
`);
if (!rd.success) { console.error('读原点失败', JSON.stringify(rd).slice(0, 300)); process.exit(1); }
const O = JSON.parse(rd.result);
console.log(`· U3 中心 (${O.x.toFixed(1)}, ${O.y.toFixed(1)})`);

/* 清旧线 */
const cl = await exec(`
const lines = await eda.pcb_PrimitiveLine.getAll();
const ids = lines.map(l => l.getState_PrimitiveId());
if (ids.length) await eda.pcb_PrimitiveLine.delete(ids);
const vias = await eda.pcb_PrimitiveVia.getAll();
const vids = vias.map(v => v.getState_PrimitiveId());
if (vids.length) await eda.pcb_PrimitiveVia.delete(vids);
return JSON.stringify({ removed: ids.length, vias: vids.length });
`);
const clr = JSON.parse(cl.result);
console.log(`· 清除旧线 ${clr.removed} 条、旧过孔 ${clr.vias} 个`);

/* 3V3 走底层：每个 3V3 焊盘旁放过孔 + 顶层短线，Bottom 走线只连过孔 */
const rd2 = await exec(`
const cs = await eda.pcb_PrimitiveComponent.getAll();
const out = [];
for (const c of cs) {
  const ps = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(c.getState_PrimitiveId());
  for (const q of ps || []) {
    const n = q.getState_Net(); if (n === '3V3') out.push({ net: n, d: c.getState_Designator(), x: q.getState_X(), y: q.getState_Y() });
  }
}
return JSON.stringify(out);
`);
const v33pads = JSON.parse(rd2.result);
const viaInfo = v33pads.map((p) => {
  const dx = p.x - O.x, dy = p.y - O.y;
  // 过孔放在焊盘"远离 U3"的一侧 35mil
  let vx = p.x, vy = p.y;
  if (Math.abs(dx) > Math.abs(dy)) vx = p.x + Math.sign(dx) * 35;
  else vy = p.y + Math.sign(dy) * -35;
  return { ...p, vx: +vx.toFixed(1), vy: +vy.toFixed(1) };
});
console.log(`· 3V3 过孔 ${viaInfo.length} 个（0.3mm 孔 / 0.6mm 盘）`);

const viaCode = `
const V = ${JSON.stringify(viaInfo)};
const S = ${JSON.stringify(W33)};
let n = 0; const errs = [];
for (const v of V) {
  try {
    const stub = await eda.pcb_PrimitiveLine.create(v.net, 1, v.x, v.y, v.vx, v.vy, S);
    if (!stub) errs.push(['stub', v.d]);
  } catch (e) { errs.push(['stub', v.d, String(e).slice(0, 40)]); }
  try {
    const via = await eda.pcb_PrimitiveVia.create(v.net, v.vx, v.vy, 11.8, 23.6);
    if (via) n++; else errs.push(['via', v.d]);
  } catch (e) { errs.push(['via', v.d, String(e).slice(0, 40)]); }
}
return JSON.stringify({ vias: n, errs: errs.slice(0, 8) });
`;
const vr = await exec(viaCode);
if (!vr.success) { console.error('过孔失败', JSON.stringify(vr).slice(0, 400)); process.exit(1); }
console.log('· 过孔写入', vr.result);

/* 写入：3V3 改底层，端点替换为过孔位置 */
const abs = R.map(([net, w, path]) => ({ net, w, layer: net === '3V3' ? 2 : 1, path: path.map(([x, y]) => [+(x + O.x).toFixed(1), +(y + O.y).toFixed(1)]) }));
for (const r of abs) {
  if (r.layer !== 2) continue;
  for (const idx of [0, r.path.length - 1]) {
    const pt = r.path[idx];
    const hit = viaInfo.find((v) => Math.abs(v.x - pt[0]) < 1 && Math.abs(v.y - pt[1]) < 1);
    if (hit) r.path[idx] = [hit.vx, hit.vy];
  }
}(([net, w, path]) => ({ net, w, path: path.map(([x, y]) => [+(x + O.x).toFixed(1), +(y + O.y).toFixed(1)]) }));
const wr = await exec(`
const RR = ${JSON.stringify(abs)};
let ok = 0; const errs = [];
for (const r of RR) {
  for (let i = 0; i + 1 < r.path.length; i++) {
    const a = r.path[i], b = r.path[i + 1];
    try {
      const t = await eda.pcb_PrimitiveLine.create(r.net, r.layer, a[0], a[1], b[0], b[1], r.w);
      if (t) ok++; else errs.push([r.net, a, b]);
    } catch (e) { errs.push([r.net, String(e).slice(0, 60)]); }
  }
}
await eda.pcb_Document.save();
return JSON.stringify({ ok, errs: errs.slice(0, 12) });
`);
if (!wr.success) { console.error('写线失败', JSON.stringify(wr).slice(0, 400)); process.exit(1); }
const res = JSON.parse(wr.result);
console.log(`· 写入 ${res.ok} 段（电源 ${W33}mil / 信号 ${WS}mil），失败 ${res.errs.length}`);
for (const e of res.errs) console.log('  ', JSON.stringify(e));
