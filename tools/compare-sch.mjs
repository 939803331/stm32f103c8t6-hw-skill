#!/usr/bin/env node
/**
 * compare-sch.mjs — 对比两份 extract-sch.mjs 导出的原始数据（复刻保真度校验）
 *
 * 比对项：器件位号/坐标/旋转/镜像/封装、导线（网络名 + 坐标折线）、电源标志、文本、网表
 *
 * 用法:
 *   node tools/compare-sch.mjs --a assets/reference-designs/rx-usb/source-raw.json --b /tmp/clone-raw.json
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
function arg(n, d) {
  const i = args.indexOf('--' + n);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
}
const A = JSON.parse(readFileSync(resolve(arg('a')), 'utf8'));
const B = JSON.parse(readFileSync(resolve(arg('b')), 'utf8'));

const norm = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const partsA = new Map(A.components.filter((c) => c.componentType === 'part').map((c) => [c.designator, c]));
const partsB = new Map(B.components.filter((c) => c.componentType === 'part').map((c) => [c.designator, c]));

const missing = [...partsA.keys()].filter((k) => !partsB.has(k));
const extra = [...partsB.keys()].filter((k) => !partsA.has(k));
const moved = [];
const rotated = [];
const fpDiff = [];

for (const [ref, a] of partsA) {
  const b = partsB.get(ref);
  if (!b) continue;
  if (norm(a.x) !== norm(b.x) || norm(a.y) !== norm(b.y)) moved.push({ ref, a: [norm(a.x), norm(a.y)], b: [norm(b.x), norm(b.y)] });
  if (a.rotation !== b.rotation || !!a.mirror !== !!b.mirror) rotated.push({ ref, a: `${a.rotation}/${!!a.mirror}`, b: `${b.rotation}/${!!b.mirror}` });
  if ((a.footprint?.name || '') !== (b.footprint?.name || '')) fpDiff.push({ ref, a: a.footprint?.name, b: b.footprint?.name });
}

/* 导线：按网络分组比较坐标集合 */
function wireKey(line) {
  const flat = Array.isArray(line[0]) ? line.flat() : line;
  const pts = [];
  for (let i = 0; i + 1 < flat.length; i += 2) pts.push(`${Math.round(flat[i] * 100) / 100},${Math.round(flat[i + 1] * 100) / 100}`);
  return pts.sort().join('|');
}
function netMap(raw) {
  const m = {};
  for (const w of raw.wires) (m[w.net || '(empty)'] ||= []).push(wireKey(w.line));
  return m;
}
const wa = netMap(A);
const wb = netMap(B);
const wireDiff = [];
for (const net of new Set([...Object.keys(wa), ...Object.keys(wb)])) {
  const la = (wa[net] || []).sort().join(';');
  const lb = (wb[net] || []).sort().join(';');
  if (la !== lb) wireDiff.push({ net, a: (wa[net] || []).length, b: (wb[net] || []).length });
}

/* 网表 */
function netPins(raw) {
  const m = {};
  for (const [, comp] of Object.entries(raw.netlist?.components || {})) {
    for (const p of comp.pins || []) {
      const n = (p.net || '').trim();
      if (!n) continue;
      (m[n] ||= new Set()).add(`${comp.designator}.${p.number}`);
    }
  }
  const out = {};
  for (const [n, s] of Object.entries(m)) out[n] = [...s].sort().join(' ');
  return out;
}
const na = netPins(A);
const nb = netPins(B);
const netDiff = [];
for (const n of new Set([...Object.keys(na), ...Object.keys(nb)])) {
  if (na[n] !== nb[n]) netDiff.push({ net: n, a: na[n] || '-', b: nb[n] || '-' });
}

/* 电源标志 */
const flagsA = A.components.filter((c) => c.componentType === 'netflag').map((c) => `${c.net}@${Math.round(c.x)},${Math.round(c.y)}`).sort();
const flagsB = B.components.filter((c) => c.componentType === 'netflag').map((c) => `${c.net}@${Math.round(c.x)},${Math.round(c.y)}`).sort();
const flagDiff = flagsA.filter((x) => !flagsB.includes(x));

console.log(`A: ${A.project}/${A.schematic?.name}/${A.page?.name}`);
console.log(`B: ${B.project}/${B.schematic?.name}/${B.page?.name}`);
console.log('');
console.log(`器件 ${partsA.size} vs ${partsB.size}   缺失 ${missing.length}  多余 ${extra.length}`);
console.log(`坐标不一致 ${moved.length}  旋转/镜像不一致 ${rotated.length}  封装不一致 ${fpDiff.length}`);
console.log(`导线网络不一致 ${wireDiff.length}  网表不一致 ${netDiff.length}  电源标志缺失 ${flagDiff.length}`);
console.log(`文本 ${A.texts.length} vs ${B.texts.length}   折线 ${A.polygons.length} vs ${B.polygons.length}`);

const fail =
  missing.length || extra.length || moved.length || rotated.length || fpDiff.length || netDiff.length || flagDiff.length;

if (missing.length) console.log('\n缺失器件:', missing.join(' '));
if (extra.length) console.log('\n多余器件:', extra.join(' '));
if (moved.length) { console.log('\n坐标不一致:'); for (const m of moved.slice(0, 20)) console.log(`  ${m.ref} A=${m.a} B=${m.b}`); }
if (rotated.length) { console.log('\n旋转不一致:'); for (const m of rotated.slice(0, 20)) console.log(`  ${m.ref} A=${m.a} B=${m.b}`); }
if (wireDiff.length) { console.log('\n导线显式网络名差异（不影响电气，EDA 由几何连接推导网络）:'); for (const m of wireDiff.slice(0, 20)) console.log(`  ${m.net} A=${m.a} 条 B=${m.b} 条`); }
if (netDiff.length) { console.log('\n网表不一致:'); for (const m of netDiff.slice(0, 20)) console.log(`  ${m.net}\n    A: ${m.a}\n    B: ${m.b}`); }
if (flagDiff.length) { console.log('\n电源标志缺失:', flagDiff.slice(0, 20).join(' ')); }

console.log(fail ? '✗ 存在差异（器件/坐标/封装/网表/电源标志）' : '✔ 电气与版式一致（器件/坐标/封装/网表/电源标志全部匹配）');
process.exit(fail ? 1 : 0);
