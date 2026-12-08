#!/usr/bin/env node
/**
 * 测试 03 — 设计文件完整性校验（纯本地，不需要 EDA）
 *
 * 对 assets/reference-designs/rx-usb/design-core-only.json 做静态检查：
 *   1. 器件清单齐全、每个器件都带库引用
 *   2. 所有坐标落在 A4 画布内
 *   3. 连通性：把导线、器件引脚、电源符号按几何位置合并，统计真正的电气网络
 *   4. 不存在悬空导线（导线必须至少连到一个引脚或电源符号）
 *
 * 引脚坐标 = 器件坐标 + 原始样例里的引脚相对偏移（旋转未改动，偏移可直接复用）。
 *
 * 运行: node tests/03-design-integrity.mjs
 * 预期: 15 器件、8 个电气网络、悬空导线 0，退出码 0
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const design = JSON.parse(readFileSync(resolve('assets/reference-designs/rx-usb/design-core-only.json'), 'utf8'));
const sourceRaw = JSON.parse(readFileSync(resolve('assets/reference-designs/rx-usb/source-raw.json'), 'utf8'));

console.log('[TEST 03] 设计文件完整性 — design-core-only.json');

/* ---- 1. 器件清单 ---- */
const EXPECT = ['U3', 'C5', 'C8', 'C9', 'C10', 'C11', 'C15', 'C16', 'R8', 'R9', 'R10', 'SW1', 'H2', 'H3', 'X1'];
const got = design.parts.map((p) => p.designator).sort();
const missing = EXPECT.filter((d) => !got.includes(d));
const noLib = design.parts.filter((p) => !p.library || !p.library.component || !p.library.component.uuid);
const W = 1170, H = 825;
const outside = design.parts.filter((p) => p.x < 0 || p.x > W || p.y < 0 || p.y > H);

console.log(`  器件 ${design.parts.length} 个: ${got.join(' ')}`);
if (missing.length) console.log(`  ✗ 缺少: ${missing.join(' ')}`);
if (noLib.length) console.log(`  ✗ 无库引用: ${noLib.map((p) => p.designator).join(' ')}`);
if (outside.length) console.log(`  ✗ 超出画布: ${outside.map((p) => `${p.designator}(${p.x},${p.y})`).join(' ')}`);

/* ---- 2. 引脚绝对坐标 ---- */
const relPins = {};
for (const pin of sourceRaw.pins) {
  const owner = sourceRaw.components.find((c) => c.id === pin.owner);
  if (!owner || !owner.designator) continue;
  (relPins[owner.designator] ||= []).push({ dx: pin.x - owner.x, dy: pin.y - owner.y });
}
const pinPts = [];
for (const p of design.parts) {
  for (const r of relPins[p.designator] || []) pinPts.push({ x: +(p.x + r.dx).toFixed(2), y: +(p.y + r.dy).toFixed(2), owner: p.designator });
}

/* ---- 3. 并查集：线段端点互相连通，落在段上的引脚/符号也并入 ---- */
const K = 10;
const key = (x, y) => `${Math.round(x * K) / K},${Math.round(y * K) / K}`;
const parent = new Map();
function find(a) {
  if (!parent.has(a)) parent.set(a, a);
  while (parent.get(a) !== a) {
    parent.set(a, parent.get(parent.get(a)));
    a = parent.get(a);
  }
  return a;
}
function union(a, b) {
  const ra = find(a), rb = find(b);
  if (ra !== rb) parent.set(ra, rb);
}

const segs = [];
for (const w of design.wires) {
  for (let i = 0; i + 3 < w.line.length; i += 2) {
    const a = { x: w.line[i], y: w.line[i + 1] };
    const b = { x: w.line[i + 2], y: w.line[i + 3] };
    segs.push({ a, b });
    union(key(a.x, a.y), key(b.x, b.y));
  }
}

const onSeg = (p, s) => {
  const TOL = 0.3;
  const minX = Math.min(s.a.x, s.b.x) - TOL, maxX = Math.max(s.a.x, s.b.x) + TOL;
  const minY = Math.min(s.a.y, s.b.y) - TOL, maxY = Math.max(s.a.y, s.b.y) + TOL;
  if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) return false;
  const cross = (s.b.x - s.a.x) * (p.y - s.a.y) - (s.b.y - s.a.y) * (p.x - s.a.x);
  return Math.abs(cross) < 1;
};

// 引脚、电源符号与线段求并
const elecPts = [...pinPts.map((p) => ({ ...p, kind: 'pin' })), ...design.netflags.map((f) => ({ x: f.x, y: f.y, kind: 'flag', owner: f.net }))];
for (const p of elecPts) {
  const kp = key(p.x, p.y);
  find(kp);
  for (const s of segs) if (onSeg(p, s)) union(kp, key(s.a.x, s.a.y));
}

/* ---- 4. 统计电气网络 ---- */
const groups = new Map();
for (const p of elecPts) {
  const r = find(key(p.x, p.y));
  if (!groups.has(r)) groups.set(r, []);
  groups.get(r).push(p);
}
const allGroups = [...groups.values()];
// 信号网络：同一组里至少有 2 个器件引脚（电源/地靠符号逻辑合并，几何上是多组，单独统计）
const sigNets = allGroups.filter((g) => g.filter((p) => p.kind === 'pin').length >= 2);
const floatingPins = allGroups.filter((g) => g.length === 1 && g[0].kind === 'pin');
// 悬空电源符号：符号没连任何引脚
const lonelyFlags = allGroups.filter((g) => g.every((p) => p.kind === 'flag'));

/* ---- 5. 悬空导线：整段既没接引脚也没接电源符号 ---- */
let dangling = 0;
for (const s of segs) {
  const root = find(key(s.a.x, s.a.y));
  const g = groups.get(root) || [];
  if (g.length === 0) dangling++;
}

console.log(`  引脚 ${pinPts.length} 个、电源符号 ${design.netflags.length} 个、导线 ${design.wires.length} 条（${segs.length} 段）`);
const swdCount = design.wires.filter((w) => w.net === 'SWDIO' || w.net === 'SWCLK').length;
// SWD 已改成直连 H3：每个网络一条带名实线，不再用两段短引线拼
const swdOk = ['SWDIO', 'SWCLK'].every((n) => design.wires.filter((w) => w.net === n).length === 1);
const sigNames = sigNets.map((g) => g.filter((p) => p.kind === 'pin').map((p) => p.owner).sort().join('+'));
console.log(`  信号网络 ${sigNets.length} 个: ${sigNames.join(' | ')}`);
console.log(`  电源符号分组 ${allGroups.filter((g) => g.some((p) => p.kind === 'flag')).length} 个，未接引脚 ${floatingPins.length} 个，悬空导线 ${dangling} 段`);
if (lonelyFlags.length) console.log(`  ✗ 孤立电源符号: ${lonelyFlags.map((g) => `${g[0].owner}(${g[0].x},${g[0].y})`).join(' ')}`);

const checks = [
  { name: '器件 15 个且无缺失', ok: design.parts.length === 15 && missing.length === 0 },
  { name: '所有器件带库引用', ok: noLib.length === 0 },
  { name: '坐标均在 A4 画布内', ok: outside.length === 0 },
  { name: '实线信号网络 ≥ 5（NRST/OSC×2/BOOT×2）', ok: sigNets.length >= 5, got: sigNets.length },
  { name: 'SWDIO/SWCLK 各 1 段带名导线（直连 H3）', ok: swdOk, got: swdCount },
  { name: '无悬空电源符号', ok: lonelyFlags.length === 0, got: lonelyFlags.length },
  { name: '无悬空导线', ok: dangling === 0, got: dangling },
];

console.log('');
for (const c of checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.name}${c.got !== undefined ? `（实测 ${c.got}）` : ''}`);

const pass = checks.every((c) => c.ok);
console.log(`\n结果: ${pass ? 'PASS' : 'FAIL'}`);
process.exit(pass ? 0 : 1);
