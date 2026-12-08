#!/usr/bin/env node
/**
 * pcb-route-manual.mjs — 45° 手工布线（逐条规划，电源走底层、信号走顶层）
 *
 * 走线角度只允许 0° / 45° / 90°：每条连接给出关键点，seg45() 把两点间折线
 * 展开成"45° 斜线 + 正交线"，不产生任意角度走线。
 *
 * 线宽：3V3 = 0.5mm（19.7mil），信号 = 0.254mm（10mil）
 */

const exec = async (code) => {
  const r = await fetch('http://localhost:49620/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return r.json();
};

const W33 = 19.7, WS = 10;

/** 两点之间：45° 斜线 + 正交线（无任意角度） */
function seg45(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (Math.abs(dx) < 0.1 || Math.abs(dy) < 0.1) return [a, b];
  const t = Math.min(Math.abs(dx), Math.abs(dy));
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const mid = [+(a[0] + sx * t).toFixed(1), +(a[1] + sy * t).toFixed(1)];
  return [a, mid, b];
}
/** 关键点序列 → 45° 折线 */
function expand(keys) {
  const out = [keys[0]];
  for (let i = 0; i + 1 < keys.length; i++) {
    const seg = seg45(keys[i], keys[i + 1]);
    for (let j = 1; j < seg.length; j++) out.push(seg[j]);
  }
  return out.filter((p, i) => i === 0 || Math.abs(p[0] - out[i - 1][0]) > 0.05 || Math.abs(p[1] - out[i - 1][1]) > 0.05);
}

/* ---------- 读 U3 中心 ---------- */
const rd = await exec(`
const cs = await eda.pcb_PrimitiveComponent.getAll();
const u3 = cs.find(c => c.getState_Designator() === 'U3' || c.getState_Designator() === 'STM32F103C8T6');
const p = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(u3.getState_PrimitiveId());
return JSON.stringify({ x: p[0].getState_X() + 108.3, y: p[0].getState_Y() + 167.4 });
`);
if (!rd.success) { console.error('读原点失败', JSON.stringify(rd).slice(0, 300)); process.exit(1); }
const O = JSON.parse(rd.result);
console.log(`· U3 中心 (${O.x.toFixed(1)}, ${O.y.toFixed(1)})`);

/* ---------- 清旧线 / 旧过孔 ---------- */
const cl = await exec(`
const lines = await eda.pcb_PrimitiveLine.getAll();
const ids = lines.map(l => l.getState_PrimitiveId());
if (ids.length) await eda.pcb_PrimitiveLine.delete(ids);
const vias = await eda.pcb_PrimitiveVia.getAll();
const vids = vias.map(v => v.getState_PrimitiveId());
if (vids.length) await eda.pcb_PrimitiveVia.delete(vids);
return JSON.stringify({ lines: ids.length, vias: vids.length });
`);
const clr = JSON.parse(cl.result);
console.log(`· 清除旧线 ${clr.lines} 条、旧过孔 ${clr.vias} 个`);

/* ---------- 读全部焊盘与元件中心（相对 U3），用于计算逃逸方向 ---------- */
const rdPad = await exec(`
const cs = await eda.pcb_PrimitiveComponent.getAll();
const pads = [], centers = {};
for (const c of cs) {
  const d = c.getState_Designator();
  centers[d] = { x: c.getState_X(), y: c.getState_Y() };
  const ps = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(c.getState_PrimitiveId());
  for (const q of ps || []) pads.push({ d, net: q.getState_Net(), x: q.getState_X(), y: q.getState_Y() });
}
return JSON.stringify({ pads, centers });
`);
const padData = JSON.parse(rdPad.result);
const allPads = padData.pads.map((p) => ({ ...p, x: p.x - O.x, y: p.y - O.y }));
const centers = {};
for (const [d, c] of Object.entries(padData.centers)) centers[d] = { x: c.x - O.x, y: c.y - O.y };

/** 找最近焊盘 */
function nearestPad(pt) {
  let best = null, bd = Infinity;
  for (const p of allPads) {
    const dist = Math.hypot(p.x - pt[0], p.y - pt[1]);
    if (dist < bd) { bd = dist; best = p; }
  }
  return best;
}
/** 逃逸方向：沿焊盘长轴（远离所属元件中心）*/
function escapeOf(pad, dist = 50) {
  const c = centers[pad.d] || { x: 0, y: 0 };
  const dx = pad.x - c.x, dy = pad.y - c.y;
  let ux = 0, uy = 0;
  if (Math.abs(dx) >= Math.abs(dy)) ux = Math.sign(dx) || 1;
  else uy = Math.sign(dy) || -1;
  return [+(pad.x + ux * dist).toFixed(1), +(pad.y + uy * dist).toFixed(1)];
}

/* ---------- 3V3 过孔 ---------- */
const rd2 = await exec(`
const cs = await eda.pcb_PrimitiveComponent.getAll();
const out = [];
for (const c of cs) {
  const ps = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(c.getState_PrimitiveId());
  for (const q of ps || []) {
    if (q.getState_Net() === '3V3') out.push({ d: c.getState_Designator(), x: q.getState_X(), y: q.getState_Y() });
  }
}
return JSON.stringify(out);
`);
const viaInfo = JSON.parse(rd2.result).map((p) => {
  const dx = p.x - O.x, dy = p.y - O.y;
  let vx = p.x, vy = p.y;
  if (Math.abs(dx) > Math.abs(dy)) vx = p.x + Math.sign(dx) * 45;
  else vy = p.y + Math.sign(dy) * -45;
  return { ...p, vx: +vx.toFixed(1), vy: +vy.toFixed(1) };
});
const vr = await exec(`
const V = ${JSON.stringify(viaInfo)};
let n = 0;
for (const v of V) {
  await eda.pcb_PrimitiveLine.create('3V3', 1, v.x, v.y, v.vx, v.vy, 19.7);
  if (await eda.pcb_PrimitiveVia.create('3V3', v.vx, v.vy, 11.8, 23.6)) n++;
}
return JSON.stringify({ vias: n });
`);
console.log(`· 3V3 过孔 ${JSON.parse(vr.result).vias} 个`);

/* ---------- 连接（关键点，mil，相对 U3 中心） ---------- */
const LINKS = [
  // 3V3（底层）：电容在前，MCU 在后
  ['3V3', W33, [[300.6, 108], [167.3, 108.2]]],
  ['3V3', W33, [[-108, 245.6], [-108.3, 167.3]]],
  ['3V3', W33, [[-245.6, -108], [-167.4, -108.3]]],
  ['3V3', W33, [[49, -245.7], [49.2, -167.4]]],
  ['3V3', W33, [[49, -245.7], [-108.3, -167.4]]],
  ['3V3', W33, [[-410, -29], [-245.6, -108]]],
  ['3V3', W33, [[-245.6, -108], [-108, 245.6]]],
  ['3V3', W33, [[-108, 245.6], [300.6, 108]]],
  ['3V3', W33, [[-108, 245.6], [60, 460]]],
  ['3V3', W33, [[49, -245.7], [-180, -419.3]]],

  // 晶振（从外侧绕开 GND 脚）
  ['$1N2177', WS, [[-29.6, -167.4], [-100, -400], [-200, -490], [-43.3, -514.5]]],
  ['$1N2177', WS, [[-43.3, -514.5], [-132.5, -520]]],
  ['$1N2178', WS, [[-9.9, -167.4], [150, -400], [152.4, -480], [43.3, -445.6]]],
  ['$1N2178', WS, [[43.3, -445.6], [152.4, -480]]],

  // SWD
  ['SWDIO', WS, [[-68.9, 167.3], [-40, 460]]],
  ['SWCLK', WS, [[-167.4, 108.2], [-140, 460]]],

  // NRST
  ['$1N2179', WS, [[9.8, -167.4], [-180, -340.7]]],
  ['$1N2179', WS, [[-180, -340.7], [-180, -380], [160, -380], [160, -340.7]]],
  ['$1N2179', WS, [[160, -340.7], [160, -490], [-274, -490], [-274, -460]]],

  // BOOT
  ['$1N2193', WS, [[-167.4, -29.6], [-310, -29]]],
  ['$1N2193', WS, [[-310, -29], [-240, -220.7]]],
  ['$1N2182', WS, [[167.3, 29.5], [300.6, 29.5]]],
];

/* ---------- 给信号线加焊盘逃逸段：先顺着焊盘方向走，再转 45° ---------- */
const LINKS2 = LINKS.map(([net, w, keys]) => {
  if (net === '3V3') return [net, w, keys]; // 3V3 端点已是过孔（本身就是逃逸点）
  const first = nearestPad(keys[0]);
  const last = nearestPad(keys[keys.length - 1]);
  const out = [];
  if (first) out.push(escapeOf(first, 55));
  out.push(...keys);
  if (last) out.push(escapeOf(last, 55));
  return [net, w, out];
});

/* ---------- 展开、平移、写入 ---------- */
const abs = LINKS2.map(([net, w, keys]) => {
  const layer = net === '3V3' ? 2 : 1;
  let path = expand(keys);
  if (net === '3V3') {
    path = path.map(([x, y]) => [x + O.x, y + O.y]);
    for (const idx of [0, path.length - 1]) {
      const hit = viaInfo.find((v) => Math.abs(v.x - path[idx][0]) < 1 && Math.abs(v.y - path[idx][1]) < 1);
      if (hit) path[idx] = [hit.vx, hit.vy];
    }
  } else {
    path = path.map(([x, y]) => [+(x + O.x).toFixed(1), +(y + O.y).toFixed(1)]);
  }
  return { net, w, layer, path };
});
const segCount = abs.reduce((n, r) => n + r.path.length - 1, 0);
console.log(`· ${abs.length} 条连接，展开为 ${segCount} 段（0°/45°/90°）`);

const wr = await exec(`
const RR = ${JSON.stringify(abs)};
let ok = 0; const errs = [];
for (const r of RR) {
  for (let i = 0; i + 1 < r.path.length; i++) {
    const a = r.path[i], b = r.path[i + 1];
    try {
      const t = await eda.pcb_PrimitiveLine.create(r.net, r.layer, a[0], a[1], b[0], b[1], r.w);
      if (t) ok++; else errs.push([r.net, a, b]);
    } catch (e) { errs.push([r.net, String(e).slice(0, 50)]); }
  }
}
await eda.pcb_Document.save();
return JSON.stringify({ ok, errs: errs.slice(0, 8) });
`);
if (!wr.success) { console.error('写线失败', JSON.stringify(wr).slice(0, 400)); process.exit(1); }
const res = JSON.parse(wr.result);
console.log(`· 写入 ${res.ok} 段，失败 ${res.errs.length}`);
for (const e of res.errs) console.log('  ', JSON.stringify(e));
