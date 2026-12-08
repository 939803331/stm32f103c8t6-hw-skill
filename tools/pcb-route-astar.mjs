#!/usr/bin/env node
/**
 * pcb-route-astar.mjs — 模拟手工布线：每条线都避让焊盘与已布走线，并给后续线留通道
 *
 * 规则：
 *   - 电源 3V3 线宽 0.5mm（19.7mil），信号 0.254mm（10mil）
 *   - 走线顺序：3V3（先粗后细）→ 晶振 → SWD → NRST → BOOT → GND
 *   - 每次布线把已有走线加入障碍，后面的线自动绕开
 *   - A* 在 10mil 栅格上找正交路径，代价含转弯惩罚（少拐弯 = 更好看）
 *
 * 用法: node tools/pcb-route-astar.mjs
 */

const exec = async (code) => {
  const r = await fetch('http://localhost:49620/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return r.json();
};

/* ---------- 1. 读当前焊盘 ---------- */
const readCode = `
const comps = await eda.pcb_PrimitiveComponent.getAll();
const out = {};
for (const c of comps) {
  const d = c.getState_Designator();
  const pads = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(c.getState_PrimitiveId());
  out[d] = (pads || []).map(p => ({ x: +p.getState_X().toFixed(1), y: +p.getState_Y().toFixed(1), net: p.getState_Net ? p.getState_Net() : '' }));
}
return JSON.stringify(out);
`;
const rRead = await exec(readCode);
if (!rRead.success) { console.error('读焊盘失败', JSON.stringify(rRead).slice(0, 300)); process.exit(1); }
const padsByComp = JSON.parse(rRead.result);

// 平移到 U3 中心为原点的相对坐标（栅格按板框 ±500 建立）
const u3c = padsByComp.U3[0];
const OX = u3c.x + 108.3, OY = u3c.y + 167.4; // 首焊盘是 VBAT(-108.3,-167.4)
const pads = [];
for (const [desg, list] of Object.entries(padsByComp)) {
  list.forEach((p, i) => pads.push({ id: `${desg}_${i}`, desg, x: +(p.x - OX).toFixed(1), y: +(p.y - OY).toFixed(1), net: p.net }));
}
console.log(`· U3 原点 (${OX}, ${OY})`);
const byNet = {};
for (const p of pads) if (p.net) (byNet[p.net] ||= []).push(p);

/* ---------- 2. 删除已有走线 ---------- */
const del = await exec(`
const lines = await eda.pcb_PrimitiveLine.getAll();
const ids = lines.map(l => l.getState_PrimitiveId());
if (ids.length) await eda.pcb_PrimitiveLine.delete(ids);
return JSON.stringify({ removed: ids.length });
`);
console.log('· 清除旧走线', JSON.parse(del.result).removed, '条');

/* ---------- 3. A* 布线 ---------- */
const STEP = 10;          // 栅格 10mil
const HALF = 500;         // 板框 ±500mil
const GRID = Math.floor(HALF / STEP);
const CLEAR_PAD = 3;      // 距焊盘 3mil
const CLEAR_TRACK = 6;    // 距已有走线 6mil
const W_POWER = 19.7;     // 0.5mm
const W_SIGNAL = 10;      // 0.254mm

/** 焊盘尺寸估计（mil，半宽） */
function padHalf(p) {
  if (p.desg === 'U3') {
    // QFP 焊盘长边沿引脚伸出方向：左右两边是横向长条，上下两边是纵向长条
    const dx = Math.abs(p.x - OX), dy = Math.abs(p.y - OY);
    return dx > dy ? [24, 6] : [6, 24];
  }
  if (p.desg === 'H3') return [28, 28];     // 排针焊盘
  if (p.desg === 'H2') return [28, 28];
  if (p.desg === 'SW1') return [30, 30];    // 按钮焊盘
  if (p.desg === 'X1') return [20, 20];
  return [20, 22];                          // 0805 / 0603
}

/** 障碍：焊盘外框 */
const obstacles = [];
for (const p of pads) {
  const [hw, hh] = padHalf(p);
  obstacles.push({ x1: p.x - hw - CLEAR_PAD, x2: p.x + hw + CLEAR_PAD, y1: p.y - hh - CLEAR_PAD, y2: p.y + hh + CLEAR_PAD, pad: p });
}
/** 已布走线（布线过程中加入） */
const tracks = [];

function blocked(x, y, from, to) {
  if (Math.abs(x) > HALF - 10 || Math.abs(y) > HALF - 10) return true;
  for (const o of obstacles) {
    if (o.pad.id === from.id || o.pad.id === to.id) continue;
    if (x >= o.x1 - 2 && x <= o.x2 + 2 && y >= o.y1 - 2 && y <= o.y2 + 2) return true;
  }
  for (const t of tracks) {
    const c = CLEAR_TRACK + t.w / 2;
    if (t.horiz) {
      if (Math.abs(y - t.y) <= c && x >= t.x1 - c && x <= t.x2 + c) return true;
    } else if (Math.abs(x - t.x) <= c && y >= t.y1 - c && y <= t.y2 + c) return true;
  }
  return false;
}

/** A*：from → to，返回坐标点列 */
function astar(from, to) {
  const key = (gx, gy) => gy * (GRID * 2 + 1) + gx;
  const toGrid = (v) => Math.round(v / STEP) + GRID;
  const toCoord = (g) => (g - GRID) * STEP;
  const sx = toGrid(from.x), sy = toGrid(from.y);
  const tx = toGrid(to.x), ty = toGrid(to.y);
  const start = key(sx, sy), goal = key(tx, ty);

  const open = [{ k: start, g: 0, f: 0, gx: sx, gy: sy, dir: 0 }];
  const best = new Map([[start, 0]]);
  const prev = new Map();
  let iter = 0;
  const MAX = 60000;

  while (open.length && iter++ < MAX) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift();
    if (cur.k === goal) {
      const path = [];
      let k = goal;
      while (k !== undefined) {
        const gy = Math.floor(k / (GRID * 2 + 1));
        const gx = k - gy * (GRID * 2 + 1);
        path.unshift([toCoord(gx), toCoord(gy)]);
        k = prev.get(k);
      }
      return path;
    }
    for (const [dx, dy, nd] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1]]) {
      const nx = cur.gx + dx, ny = cur.gy + dy;
      if (nx < 0 || ny < 0 || nx > GRID * 2 || ny > GRID * 2) continue;
      const x = toCoord(nx), y = toCoord(ny);
      if (blocked(x, y, from, to)) continue;
      const nk = key(nx, ny);
      const turn = cur.dir && cur.dir !== (dx === 1 ? 1 : dx === -1 ? 2 : dy === 1 ? 3 : 4) ? 3 : 0;
      const ng = cur.g + 1 + turn;
      if (best.has(nk) && best.get(nk) <= ng) continue;
      best.set(nk, ng);
      prev.set(nk, cur.k);
      const h = Math.abs(nx - tx) + Math.abs(ny - ty);
      open.push({ k: nk, g: ng, f: ng + h, gx: nx, gy: ny, dir: dx === 1 ? 1 : dx === -1 ? 2 : dy === 1 ? 3 : 4 });
    }
  }
  return null;
}

/** 折线压成最少段 */
function simplify(path) {
  if (path.length < 3) return path;
  const out = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const a = out[out.length - 1], b = path[i], c = path[i + 1];
    const d1 = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])].join(',');
    const d2 = [Math.sign(c[0] - b[0]), Math.sign(c[1] - b[1])].join(',');
    if (d1 !== d2) out.push(b);
  }
  out.push(path[path.length - 1]);
  return out;
}

/* ---------- 4. 连接表（手工指定，保证电源先过电容、难线先走） ---------- */
function find(desg, net, idx = 0) {
  return (byNet[net] || []).filter((p) => p.desg === desg)[idx];
}

const LINKS = [];
// 3V3：电容在前，MCU 在后；先主干再分支
const v33 = (d, i) => find(d, '3V3', i);
LINKS.push(
  { net: '3V3', w: W_POWER, a: v33('H2', 0), b: v33('C10', 0) },
  { net: '3V3', w: W_POWER, a: v33('C10', 0), b: v33('C8', 0) },
  { net: '3V3', w: W_POWER, a: v33('C8', 0), b: v33('C9', 0) },
  { net: '3V3', w: W_POWER, a: v33('C9', 0), b: v33('H3', 0) },
  { net: '3V3', w: W_POWER, a: v33('C9', 0), b: v33('C11', 0) },
  { net: '3V3', w: W_POWER, a: v33('C11', 0), b: v33('R8', 0) },
  { net: '3V3', w: W_POWER, a: v33('C10', 0), b: find('U3', '3V3', 4) },
  { net: '3V3', w: W_POWER, a: v33('C8', 0), b: find('U3', '3V3', 2) },
  { net: '3V3', w: W_POWER, a: v33('C9', 0), b: find('U3', '3V3', 3) },
  { net: '3V3', w: W_POWER, a: v33('C11', 0), b: find('U3', '3V3', 1) },
  { net: '3V3', w: W_POWER, a: v33('C11', 0), b: find('U3', '3V3', 0) },
);
// 晶振（高频优先、短而直）
LINKS.push(
  { net: '$1N2177', w: W_SIGNAL, a: find('X1', '$1N2177', 0), b: find('C15', '$1N2177', 0) },
  { net: '$1N2177', w: W_SIGNAL, a: find('X1', '$1N2177', 0), b: find('U3', '$1N2177', 0) },
  { net: '$1N2178', w: W_SIGNAL, a: find('X1', '$1N2178', 0), b: find('C16', '$1N2178', 0) },
  { net: '$1N2178', w: W_SIGNAL, a: find('X1', '$1N2178', 0), b: find('U3', '$1N2178', 0) },
);
// SWD
LINKS.push(
  { net: 'SWDIO', w: W_SIGNAL, a: find('H3', 'SWDIO', 0), b: find('U3', 'SWDIO', 0) },
  { net: 'SWCLK', w: W_SIGNAL, a: find('H3', 'SWCLK', 0), b: find('U3', 'SWCLK', 0) },
);
// NRST
LINKS.push(
  { net: '$1N2179', w: W_SIGNAL, a: find('U3', '$1N2179', 0), b: find('R8', '$1N2179', 0) },
  { net: '$1N2179', w: W_SIGNAL, a: find('R8', '$1N2179', 0), b: find('C5', '$1N2179', 0) },
  { net: '$1N2179', w: W_SIGNAL, a: find('C5', '$1N2179', 0), b: find('SW1', '$1N2179', 0) },
);
// BOOT
LINKS.push(
  { net: '$1N2193', w: W_SIGNAL, a: find('U3', '$1N2193', 0), b: find('H2', '$1N2193', 0) },
  { net: '$1N2193', w: W_SIGNAL, a: find('H2', '$1N2193', 0), b: find('R10', '$1N2193', 0) },
  { net: '$1N2182', w: W_SIGNAL, a: find('U3', '$1N2182', 0), b: find('R9', '$1N2182', 0) },
);

/* ---------- 5. 执行布线 ---------- */
const routes = [];
let okCount = 0;
for (const link of LINKS) {
  if (!link.a || !link.b) { console.log('  ⚠ 缺焊盘', link.net, link.a && link.a.id, link.b && link.b.id); continue; }
  const raw = astar(link.a, link.b);
  if (!raw) { console.log(`  ✗ 无路径 ${link.net}: ${link.a.id} → ${link.b.id}`); continue; }
  const path = simplify(raw);
  routes.push({ net: link.net, w: link.w, path });
  okCount++;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1];
    tracks.push({ horiz: a[1] === b[1], x: a[0], y: a[1], x1: Math.min(a[0], b[0]), x2: Math.max(a[0], b[0]), y1: Math.min(a[1], b[1]), y2: Math.max(a[1], b[1]), w: link.w });
  }
}
console.log(`· A* 规划 ${okCount}/${LINKS.length} 条连接，共 ${routes.length} 条走线`);

const absRoutes = routes.map((r) => ({ ...r, path: r.path.map(([x, y]) => [x + OX, y + OY]) }));
const code = `
const R = ${JSON.stringify(absRoutes)};
let ok = 0; const errs = [];
for (const r of R) {
  for (let i = 0; i + 1 < r.path.length; i++) {
    const a = r.path[i], b = r.path[i + 1];
    try {
      const t = await eda.pcb_PrimitiveLine.create(r.net, 1, a[0], a[1], b[0], b[1], r.w);
      if (t) ok++; else errs.push([r.net, a, b]);
    } catch (e) { errs.push([r.net, String(e).slice(0, 50)]); }
  }
}
await eda.pcb_Document.save();
return JSON.stringify({ ok, errs: errs.slice(0, 10) });
`;
const rw = await exec(code);
if (!rw.success) { console.error('写入失败', JSON.stringify(rw).slice(0, 400)); process.exit(1); }
const res = JSON.parse(rw.result);
console.log(`· 实际写入 ${res.ok} 段，失败 ${res.errs.length} 段`);
for (const e of res.errs) console.log('  ', JSON.stringify(e));
