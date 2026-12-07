#!/usr/bin/env node
/**
 * analyze-design.mjs — 把 extract-sch.mjs 导出的原始图元数据，整理成可复刻的 design.json
 *
 * 数据来源分两层：
 *  1. 权威网表：EDA 自带 netlist 的 pinInfoMap（引脚 → 网络）
 *  2. 几何推断：导线折线 + 引脚坐标 + 电源标志 做并查集，用来交叉校验权威网表
 *     （两者不一致时打印差异，通常意味着原图存在悬空/误连）
 *
 * 用法:
 *   node tools/analyze-design.mjs --in assets/reference-designs/rx-usb/source-raw.json \
 *                                 --out assets/reference-designs/rx-usb/design.json
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
function arg(n, d) {
  const i = args.indexOf('--' + n);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
}

const IN = resolve(arg('in', 'assets/reference-designs/rx-usb/source-raw.json'));
const OUT = resolve(arg('out', 'assets/reference-designs/rx-usb/design.json'));

const raw = JSON.parse(readFileSync(IN, 'utf8'));

/* ---------------- 1. 权威网表 ---------------- */

const parts = [];
const byRef = {};
for (const c of raw.components) {
  if (c.componentType !== 'part') continue;
  parts.push({ ref: c.designator, uid: c.uniqueId, id: c.id });
  byRef[c.designator] = c;
}

const nets = {};
const pinNets = {};      // ref -> [{pin, pinName, net}]
const floatingPins = {}; // ref -> [pinName]

for (const [, comp] of Object.entries(raw.netlist?.components || {})) {
  const ref = comp.designator;
  if (!ref) continue;
  for (const p of comp.pins || []) {
    const net = (p.net || '').trim();
    if (!net) {
      (floatingPins[ref] ||= []).push(`${p.number}:${p.name}`);
      continue;
    }
    (nets[net] ||= []).push({ ref, pin: p.number, pinName: p.name });
    (pinNets[ref] ||= []).push({ pin: p.number, pinName: p.name, net });
  }
}

const sortPins = (a, b) =>
  a.ref.localeCompare(b.ref, 'en', { numeric: true }) ||
  String(a.pin).localeCompare(String(b.pin), 'en', { numeric: true });
for (const n of Object.keys(nets)) nets[n].sort(sortPins);

/* ---------------- 2. 几何推断（交叉校验） ---------------- */

const TOL = 0.3;
const key = (x, y) => `${Math.round(x / TOL) * TOL},${Math.round(y / TOL) * TOL}`;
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
function segmentsOf(line) {
  const out = [];
  if (!Array.isArray(line) || line.length < 2) return out;
  if (Array.isArray(line[0])) { for (const s of line) out.push(...segmentsOf(s)); return out; }
  for (let i = 0; i + 3 < line.length; i += 2) out.push([[line[i], line[i + 1]], [line[i + 2], line[i + 3]]]);
  return out;
}

for (const w of raw.wires) {
  for (const s of segmentsOf(w.line)) union(key(s[0][0], s[0][1]), key(s[1][0], s[1][1]));
}
const rootNet = new Map();
for (const w of raw.wires) {
  if (!w.net) continue;
  for (const s of segmentsOf(w.line)) {
    const r = find(key(s[0][0], s[0][1]));
    if (!rootNet.has(r)) rootNet.set(r, w.net);
  }
}
for (const c of raw.components) {
  if (c.componentType !== 'netflag') continue;
  for (const p of raw.pins.filter((x) => x.owner === c.id)) {
    const r = find(key(p.x, p.y));
    if (!rootNet.has(r)) rootNet.set(r, c.net);
  }
}

const geomNets = {};
const geomMismatch = [];
for (const p of raw.pins) {
  const owner = raw.components.find((c) => c.id === p.owner);
  if (!owner || owner.componentType !== 'part') continue;
  const net = rootNet.get(find(key(p.x, p.y)));
  if (!net) continue;
  (geomNets[net] ||= []).push({ ref: owner.designator, pin: p.number, pinName: p.name });
  const auth = (pinNets[owner.designator] || []).find((x) => String(x.pin) === String(p.number));
  if (!auth || auth.net !== net) {
    geomMismatch.push({ ref: owner.designator, pin: p.number, pinName: p.name, geom: net, netlist: auth ? auth.net : null });
  }
}

/* ---------------- 3. 元件整理 ---------------- */

const attrsByParent = {};
for (const a of raw.attributes) (attrsByParent[a.parentId] ||= []).push(a);
const attrOf = (id, k) => (attrsByParent[id] || []).find((a) => a.key === k)?.value;

const outParts = [];
for (const c of raw.components) {
  if (c.componentType !== 'part') continue;
  const labels = (attrsByParent[c.id] || [])
    .filter((a) => ['Designator', 'Name', 'Value'].includes(a.key))
    .filter((a) => a.x !== null && a.x !== undefined)
    .map((a) => ({
      key: a.key,
      value: a.value,
      x: a.x,
      y: a.y,
      rotation: a.rotation ?? 0,
      valueVisible: a.valueVisible ?? null,
      fontSize: a.fontSize ?? null,
      alignMode: a.alignMode ?? null,
    }));

  outParts.push({
    designator: c.designator,
    value: attrOf(c.id, 'Value') ?? null,
    manufacturerPart: attrOf(c.id, 'Manufacturer Part') ?? null,
    lcsc: attrOf(c.id, 'Supplier Part') ?? null,
    manufacturer: attrOf(c.id, 'Manufacturer') ?? null,
    deviceName: c.component?.name ?? null,
    symbolName: c.symbol?.name ?? null,
    footprintName: c.footprint?.name ?? null,
    x: c.x,
    y: c.y,
    rotation: c.rotation,
    mirror: c.mirror,
    addIntoBom: c.addIntoBom,
    addIntoPcb: c.addIntoPcb,
    library: {
      component: c.component ? { uuid: c.component.uuid, libraryUuid: c.component.libraryUuid, name: c.component.name } : null,
      symbol: c.symbol ? { uuid: c.symbol.uuid, libraryUuid: c.symbol.libraryUuid, name: c.symbol.name } : null,
      footprint: c.footprint ? { uuid: c.footprint.uuid, libraryUuid: c.footprint.libraryUuid, name: c.footprint.name } : null,
    },
    labels,
    nets: (pinNets[c.designator] || []).sort((a, b) => String(a.pin).localeCompare(String(b.pin), 'en', { numeric: true })),
    floatingPins: floatingPins[c.designator] || [],
  });
}
outParts.sort((a, b) => String(a.designator).localeCompare(String(b.designator), 'en', { numeric: true }));

/* 图框（sheet 元件 Drawing-Symbol_*）：连同静态明细项一起沉淀，复刻时一并重建 */
const sheetComp = raw.components.find((c) => c.componentType === 'sheet');
const frame = sheetComp
  ? {
      library: sheetComp.component,
      x: sheetComp.x,
      y: sheetComp.y,
      rotation: sheetComp.rotation,
      attrs: Object.fromEntries(
        (attrsByParent[sheetComp.id] || [])
          .filter((a) => !a.key.startsWith('@') && a.value !== '' && a.value !== null && a.value !== undefined && ['Device', 'Symbol'].indexOf(a.key) < 0)
          .map((a) => [a.key, String(a.value)])
      ),
    }
  : null;

const netflags = raw.components
  .filter((c) => c.componentType === 'netflag')
  .map((c) => ({ net: c.net, x: c.x, y: c.y, rotation: c.rotation, mirror: c.mirror }));

const design = {
  schema: 'stm32-hw-skill/reference-design@1',
  name: 'RX_USB_MCU_CORE',
  description: 'STM32F103C8T6 + USB Type-A 供电 + AMS1117-3.3 + 8MHz HSE + 复位 + BOOT0/1 + SWD + nRF24L01 接口',
  source: {
    project: raw.project,
    schematic: raw.schematic,
    page: raw.page,
    extractedAt: raw.extractedAt,
  },
  stats: {
    parts: outParts.length,
    netflags: netflags.length,
    wires: raw.wires.length,
    texts: raw.texts.length,
    polygons: raw.polygons.length,
    nets: Object.keys(nets).length,
    pins: raw.pins.length,
    floatingPinCount: Object.values(floatingPins).reduce((n, a) => n + a.length, 0),
    geomMismatchCount: geomMismatch.length,
  },
  parts: outParts,
  frame,
  netflags,
  wires: raw.wires.map((w) => {
    let net = (w.net || '').trim();
    let fromGeom = false;
    if (!net) {
      const segs = segmentsOf(w.line);
      if (segs.length) {
        const r = find(key(segs[0][0][0], segs[0][0][1]));
        net = rootNet.get(r) || '';
        fromGeom = !!net;
      }
    }
    return { line: w.line, net, originalNet: w.net || '', netFromGeometry: fromGeom, lineWidth: w.lineWidth };
  }),
  texts: raw.texts.map((t) => ({ x: t.x, y: t.y, content: t.content, fontSize: t.fontSize, alignMode: t.alignMode })),
  polygons: raw.polygons.map((p) => ({ line: p.line, lineWidth: p.lineWidth })),
  nets,
  floatingPins,
  geomCrossCheck: { nets: geomNets, mismatches: geomMismatch },
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(design, null, 2), 'utf8');

/* ---------------- 报告 ---------------- */

console.log(`✔ ${raw.project} / ${raw.schematic?.name} / ${raw.page?.name}`);
console.log(`  元件 ${outParts.length}  电源标志 ${netflags.length}  导线 ${raw.wires.length}  网络 ${Object.keys(nets).length}`);
console.log(`  悬空引脚 ${design.stats.floatingPinCount}  几何 vs 网表 差异 ${geomMismatch.length}`);
console.log('');
console.log('元件清单');
for (const p of outParts) {
  console.log(
    `  ${String(p.designator).padEnd(5)} ${String(p.value ?? '-').padEnd(13)} ${String(p.manufacturerPart ?? '-').padEnd(20)} ${String(p.footprintName ?? '').padEnd(34)} (${p.x},${p.y}) r${p.rotation}${p.mirror ? ' M' : ''}`
  );
}
console.log('');
console.log('网络表（权威）');
for (const [net, list] of Object.entries(nets)) {
  console.log(`  ${net.padEnd(10)} ${list.map((l) => `${l.ref}.${l.pin}(${l.pinName})`).join(' ')}`);
}
if (Object.keys(floatingPins).length) {
  console.log('');
  console.log('悬空/未接引脚');
  for (const [ref, list] of Object.entries(floatingPins)) console.log(`  ${ref}: ${list.join(' ')}`);
}
if (geomMismatch.length) {
  console.log('');
  console.log('⚠ 几何推断与网表不一致（需人工确认）');
  for (const m of geomMismatch.slice(0, 20)) console.log(`  ${m.ref}.${m.pin}(${m.pinName}) geom=${m.geom} netlist=${m.netlist}`);
}
console.log('');
console.log(`→ ${OUT}`);
