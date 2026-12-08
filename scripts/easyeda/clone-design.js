#!/usr/bin/env node
/**
 * clone-design.js — 把 reference-design 的 design.json 一比一复刻到当前原理图页
 *
 * 复刻内容：
 *   器件（按 LCSC 编号在当前库上下文重新解析，避免跨工程 uuid 失效）
 *   + 位号/名称/值标签位置 + 电源标志 + 导线（含网络名）+ 分区折线 + 文本注释 + 图框
 *
 * 用法:
 *   node scripts/easyeda/clone-design.js --design assets/reference-designs/rx-usb/design.json --execute
 *   node scripts/easyeda/clone-design.js --design ... --execute --page <pageUuid> --clear
 *   node scripts/easyeda/clone-design.js --design ... --print     # 打印单段代码（小样例用）
 *
 * 选项:
 *   --execute   通过桥接执行（推荐，自动分批避免 30s 超时）
 *   --print     只打印合并后的单段代码
 *   --clear     执行前清空当前页
 *   --port N    桥接端口，默认 49620
 *   --batch N   每批器件数，默认 4
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
function arg(n, d) {
  const i = args.indexOf('--' + n);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d;
}
const flag = (n) => args.includes('--' + n);

const DESIGN_PATH = resolve(arg('design', 'assets/reference-designs/rx-usb/design.json'));
const PAGE_INFO_PATH = resolve(arg('page-info', 'assets/reference-designs/rx-usb/page-info.json'));
const PORT = Number(arg('port', process.env.EDA_BRIDGE_PORT || 49620));
const PAGE = arg('page', '');
const BATCH = Math.max(1, Number(arg('batch', 4)));
const DO_EXEC = flag('execute');
const DO_CLEAR = flag('clear');

const design = JSON.parse(readFileSync(DESIGN_PATH, 'utf8'));
const pageInfo = existsSync(PAGE_INFO_PATH) ? JSON.parse(readFileSync(PAGE_INFO_PATH, 'utf8')) : null;

/* ---------------- 代码片段 ---------------- */

const CLEAR_CODE = `
const out = {};
const wIds = await eda.sch_PrimitiveWire.getAllPrimitiveId();
if (wIds && wIds.length) { await eda.sch_PrimitiveWire.delete(wIds); out.wires = wIds.length; }
const tIds = await eda.sch_PrimitiveText.getAllPrimitiveId();
if (tIds && tIds.length) { await eda.sch_PrimitiveText.delete(tIds); out.texts = tIds.length; }
const pIds = await eda.sch_PrimitivePolygon.getAllPrimitiveId();
if (pIds && pIds.length) { await eda.sch_PrimitivePolygon.delete(pIds); out.polygons = pIds.length; }
const list = await eda.sch_PrimitiveComponent.getAll();
const ids = list.filter(c => c.getState_ComponentType() !== "sheet").map(c => c.getState_PrimitiveId());
if (ids.length) { await eda.sch_PrimitiveComponent.delete(ids); out.components = ids.length; }
await eda.sch_Document.save();
return JSON.stringify(out);
`;

const RESOLVE_CODE = `
const sys = await eda.lib_LibrariesList.getSystemLibraryUuid();
const P = ${JSON.stringify(
  design.parts.map((p) => ({
    designator: p.designator,
    lcsc: p.lcsc,
    deviceName: p.deviceName,
    lib: p.library?.component || null,
  }))
)};
const out = {};
for (const p of P) {
  let ref = null, via = null;
  if (p.lcsc) {
    try {
      const r = await eda.lib_Device.getByLcscIds([p.lcsc], sys);
      if (r && r.length) {
        const hit = r.find(x => x.name === p.deviceName) || r[0];
        ref = { libraryUuid: hit.libraryUuid || sys, uuid: hit.uuid };
        via = 'lcsc';
      }
    } catch (e) {}
  }
  if (!ref && p.deviceName) {
    const libs = [];
    if (p.lib && p.lib.libraryUuid) libs.push(p.lib.libraryUuid);
    let personal = null;
    try { personal = await eda.lib_LibrariesList.getPersonalLibraryUuid(); } catch (e) {}
    if (personal && !libs.includes(personal)) libs.push(personal);
    if (!libs.includes(sys)) libs.push(sys);
    for (const lb of libs) {
      try {
        const s = await eda.lib_Device.search(p.deviceName, lb);
        if (s && s.length) {
          const hit = s.find(x => x.name === p.deviceName) || s[0];
          ref = { libraryUuid: hit.libraryUuid || lb, uuid: hit.uuid };
          via = 'search:' + lb.slice(0, 6);
          break;
        }
      } catch (e) {}
    }
  }
  if (!ref && p.lib && p.lib.uuid && p.lib.libraryUuid) {
    try {
      const g = await eda.lib_Device.get(p.lib.uuid, p.lib.libraryUuid);
      if (g) { ref = { libraryUuid: p.lib.libraryUuid, uuid: p.lib.uuid }; via = 'lib'; }
    } catch (e) {}
  }
  out[p.designator] = ref ? { ...ref, via } : null;
}
return JSON.stringify(out);
`;

function placeCode(batch) {
  return `
const B = ${JSON.stringify(batch)};
const log = [];
for (const p of B) {
  try {
    const c = await eda.sch_PrimitiveComponent.create(
      p.libRef, p.x, p.y, undefined, ((360 - (p.rotation || 0)) % 360), !!p.mirror, p.addIntoBom !== false, p.addIntoPcb !== false
    );
    if (!c) { log.push({ d: p.designator, err: 'create returned undefined' }); continue; }
    const pid = c.getState_PrimitiveId();
    if (p.designator) await eda.sch_PrimitiveComponent.modify(pid, { designator: p.designator });
    if (p.labels && p.labels.length) {
      const attrs = await eda.sch_PrimitiveAttribute.getAll(pid);
      for (const w of p.labels) {
        const a = attrs.find(x => x.getState_Key() === w.key);
        if (!a) continue;
        const patch = {};
        if (w.x !== null && w.x !== undefined) patch.x = w.x;
        if (w.y !== null && w.y !== undefined) patch.y = w.y;
        if (w.rotation !== null && w.rotation !== undefined) patch.rotation = w.rotation;
        if (w.valueVisible !== null && w.valueVisible !== undefined) patch.valueVisible = w.valueVisible;
        if (w.fontSize !== null && w.fontSize !== undefined) patch.fontSize = w.fontSize;
        if (Object.keys(patch).length) await eda.sch_PrimitiveAttribute.modify(a, patch);
      }
    }
    log.push({ d: p.designator, pid });
  } catch (e) {
    log.push({ d: p.designator, err: String(e) });
  }
}
return JSON.stringify(log);
`;
}

const FLAG_CODE = `
const F = ${JSON.stringify(design.netflags)};
let n = 0; const errs = [];
for (const f of F) {
  try {
    const kind = /gnd/i.test(f.net) ? 'Ground' : (/agnd/i.test(f.net) ? 'AnalogGround' : 'Power');
    const c = await eda.sch_PrimitiveComponent.createNetFlag(kind, f.net, f.x, f.y, f.rotation || 0, !!f.mirror);
    n++;
    // 强制网络名文字水平，并放到符号外侧（否则侧向/倒置时文字会竖排压线）
    if (c) {
      const attrs = await eda.sch_PrimitiveAttribute.getAll(c.getState_PrimitiveId());
      const nm = attrs.find(a => a.getState_Key() === 'Name');
      if (nm) {
        // 网络名文字放在符号"朝向的外侧"，与符号延伸方向一致，水平书写
        const isGnd = /gnd/i.test(f.net);
        const up = isGnd ? (f.rotation === 180) : (f.rotation === 0);
        // 符号图形高度不同（3V3 约 6、GND 约 10），文字要放到图形外侧才不压
        const off = isGnd ? 26 : 17;
        await eda.sch_PrimitiveAttribute.modify(nm, {
          rotation: 0,
          x: f.x,
          y: up ? f.y + off : f.y - off,
          valueVisible: true,
          keyVisible: false,
        });
      }
    }
  } catch (e) { errs.push({ net: f.net, at: [f.x, f.y], err: String(e) }); }
}
return JSON.stringify({ placed: n, total: F.length, errs });
`;

function wireCode(batch) {
  return `
const W = ${JSON.stringify(batch)};
let n = 0; const errs = [], skipped = []; let diagonals = 0;
for (const w of W) {
  const flat = Array.isArray(w.line[0]) ? w.line.flat() : w.line;
  let degenerate = true;
  for (let i = 2; i < flat.length; i += 2) {
    if (flat[i] !== flat[0] || flat[i + 1] !== flat[1]) { degenerate = false; break; }
  }
  if (degenerate) { skipped.push(w.line); continue; }
  try {
    await eda.sch_PrimitiveWire.create(w.line, w.net || undefined, null, w.lineWidth ?? null);
    n++;
  } catch (e) {
    // 折线带回折/自相交时 create 会拒绝：拆成简单线段逐条重试
    const pts = [];
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
    let ok = 0;
    for (let i = 1; i < pts.length; i++) {
      if (pts[i][0] === pts[i - 1][0] && pts[i][1] === pts[i - 1][1]) continue;
      try {
        await eda.sch_PrimitiveWire.create([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]], w.net || undefined, null, w.lineWidth ?? null);
        ok++;
      } catch (e2) {
        // 斜线段：导线 API 只接受正交，退回用折线图元复刻（视觉一致，电气由网络名保证）
        try {
          await eda.sch_PrimitivePolygon.create([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]], null, null, w.lineWidth ?? null);
          ok++;
          diagonals++;
        } catch (e3) { errs.push({ net: w.net, seg: [pts[i - 1], pts[i]], err: String(e3) }); }
      }
    }
    if (ok) n++; else errs.push({ net: w.net, line: w.line, err: String(e) });
  }
}
return JSON.stringify({ placed: n, total: W.length, skipped: skipped.length, diagonals, errs });
`;
}

const SHAPE_CODE = `
const G = ${JSON.stringify(design.polygons || [])};
const T = ${JSON.stringify(design.texts || [])};
let pg = 0, tx = 0; const errs = [];
for (const g of G) { try { await eda.sch_PrimitivePolygon.create(g.line, g.color ?? null, null, g.lineWidth ?? null); pg++; } catch (e) { errs.push({ shape: 'polygon', err: String(e) }); } }
for (const t of T) { try { await eda.sch_PrimitiveText.create(t.x, t.y, t.content, 0, t.color ?? null, null, t.fontSize ?? null); tx++; } catch (e) { errs.push({ shape: 'text', err: String(e) }); } }
return JSON.stringify({ polygons: pg, texts: tx, errs });
`;

const FRAME_CODE = design.frame
  ? `
const F = ${JSON.stringify(design.frame)};
const sys = await eda.lib_LibrariesList.getSystemLibraryUuid();
let ref = null;
if (F.library && F.library.name) {
  try {
    const s = await eda.lib_Device.search(F.library.name, sys);
    if (s && s.length) { const hit = s.find(x => x.name === F.library.name) || s[0]; ref = { libraryUuid: hit.libraryUuid || sys, uuid: hit.uuid }; }
  } catch (e) {}
}
if (!ref && F.library && F.library.uuid && F.library.libraryUuid) {
  try { const g = await eda.lib_Device.get(F.library.uuid, F.library.libraryUuid); if (g) ref = { libraryUuid: F.library.libraryUuid, uuid: F.library.uuid }; } catch (e) {}
}
if (!ref) return JSON.stringify({ ok: false, err: 'frame device not found' });
const c = await eda.sch_PrimitiveComponent.create(ref, F.x, F.y, undefined, F.rotation || 0, false, false, false);
if (!c) return JSON.stringify({ ok: false, err: 'frame create failed' });
const attrs = await eda.sch_PrimitiveAttribute.getAll(c.getState_PrimitiveId());
let set = 0;
for (const [k, v] of Object.entries(F.attrs || {})) {
  const a = attrs.find(x => x.getState_Key() === k);
  if (!a) continue;
  try { await eda.sch_PrimitiveAttribute.modify(a, { value: String(v) }); set++; } catch (e) {}
}
return JSON.stringify({ ok: true, name: F.library.name, attrsSet: set });
`
  : `return JSON.stringify({ ok: true, skipped: true });`;

const TITLE_CODE = pageInfo
  ? `
const tb = ${JSON.stringify(pageInfo.titleBlockData || {})};
const patch = {};
for (const [k, v] of Object.entries(tb)) { if (!k.startsWith('@')) patch[k] = v; }
let lastErr = null;
try { await eda.dmt_Schematic.getCurrentSchematicPageInfo(); } catch (e) {}
await new Promise(r => setTimeout(r, 800));
for (let attempt = 0; attempt < 4; attempt++) {
  try { await eda.dmt_Schematic.modifySchematicPageTitleBlock(true, patch); return JSON.stringify({ ok: true, attempt }); }
  catch (e) { lastErr = String(e); await new Promise(r => setTimeout(r, 1200)); }
}
return JSON.stringify({ ok: false, err: lastErr });
`
  : `return JSON.stringify({ ok: true, skipped: true });`;

const SAVE_CODE = `await eda.sch_Document.save(); return 'saved';`;

/* ---------------- 执行 ---------------- */

async function execute(code) {
  const r = await fetch(`http://localhost:${PORT}/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const j = await r.json();
  if (!j.success) throw new Error('EDA 执行失败: ' + JSON.stringify(j).slice(0, 800));
  return j.result;
}

if (!DO_EXEC) {
  // 单段合并版，供人工粘贴（大样例可能超时，仅用于检查）
  const merged = [
    CLEAR_CODE.replace(/return JSON.stringify\(out\);/, ''),
    RESOLVE_CODE.replace('return JSON.stringify(out);', '').replace('const out = {};', 'const out = {};'),
    placeCode(design.parts.map((p) => ({ ...p, libRef: p.library?.component })))
      .replace('const B =', 'const B ='),
  ];
  console.log('/* 单段合并版仅用于小样例/审阅；完整复刻请用 --execute（自动分批） */');
  console.log([CLEAR_CODE, RESOLVE_CODE, FLAG_CODE, SHAPE_CODE, TITLE_CODE, SAVE_CODE].join('\n'));
  process.exit(0);
}

const h = await (await fetch(`http://localhost:${PORT}/health`)).json();
if (!h.edaConnected) {
  console.error('× EDA 未连接:', JSON.stringify(h));
  process.exit(1);
}

const t0 = Date.now();

if (PAGE) await execute(`await eda.dmt_EditorControl.openDocument(${JSON.stringify(PAGE)}); await new Promise(r=>setTimeout(r,1200)); return 'ok';`);

if (DO_CLEAR) {
  const c = JSON.parse(await execute(CLEAR_CODE));
  console.log(`· 清空：器件 ${c.components || 0}  导线 ${c.wires || 0}  文本 ${c.texts || 0}  折线 ${c.polygons || 0}`);
}

if (flag('frame')) {
  try {
    const frameRes = JSON.parse(await execute(FRAME_CODE));
    console.log(`· 图框：${frameRes.ok ? (frameRes.skipped ? '跳过' : '已放置 ' + frameRes.name + '，明细项 ' + (frameRes.attrsSet || 0)) : '失败 ' + frameRes.err}`);
  } catch (e) {
    console.log(`· 图框：跳过（${String(e.message || e).slice(0, 80)}）`);
  }
}

const refs = JSON.parse(await execute(RESOLVE_CODE));
const unresolved = Object.entries(refs).filter(([, v]) => !v).map(([k]) => k);
console.log(`· 器件解析：${Object.values(refs).filter(Boolean).length}/${design.parts.length} 命中${unresolved.length ? '，未命中 ' + unresolved.join(' ') : ''}`);

let placed = 0;
const placeErrs = [];
for (let i = 0; i < design.parts.length; i += BATCH) {
  const batch = design.parts.slice(i, i + BATCH)
    .filter((p) => refs[p.designator])
    .map((p) => ({ ...p, libRef: refs[p.designator] }));
  if (!batch.length) continue;
  const log = JSON.parse(await execute(placeCode(batch)));
  for (const item of log) {
    if (item.err) placeErrs.push(item); else placed++;
  }
  process.stdout.write(`  · 器件 ${Math.min(i + BATCH, design.parts.length)}/${design.parts.length}\r`);
}
console.log(`· 器件放置：${placed}/${design.parts.length}${placeErrs.length ? '，失败 ' + placeErrs.length : ''}`);

const flags = JSON.parse(await execute(FLAG_CODE));
console.log(`· 电源标志：${flags.placed}/${flags.total}`);

let wired = 0;
let diagonalCount = 0;
const wireErrs = [];
const WB = 20;
for (let i = 0; i < design.wires.length; i += WB) {
  const batch = design.wires.slice(i, i + WB);
  const r = JSON.parse(await execute(wireCode(batch)));
  wired += r.placed;
  diagonalCount += r.diagonals || 0;
  wireErrs.push(...r.errs);
}
console.log(`· 导线：${wired}/${design.wires.length}${diagonalCount ? `（其中 ${diagonalCount} 段斜线用折线图元替代）` : ''}${wireErrs.length ? '，失败 ' + wireErrs.length : ''}`);

const shapes = JSON.parse(await execute(SHAPE_CODE));
console.log(`· 分区折线 ${shapes.polygons}  文本 ${shapes.texts}`);

if (flag('title')) {
  try {
    const title = JSON.parse(await execute(TITLE_CODE));
    console.log(`· 图框明细：${title.ok ? '已应用' : '失败 ' + title.err}`);
  } catch (e) {
    console.log(`· 图框明细：跳过（${String(e.message || e).slice(0, 60)}）`);
  }
}

await execute(SAVE_CODE);

const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`✔ 复刻完成 ${secs}s`);
if (unresolved.length) console.log(`⚠ 未解析器件（需手工处理）：${unresolved.join(' ')}`);
const allErrs = [...placeErrs, ...flags.errs, ...wireErrs, ...shapes.errs];
if (allErrs.length) {
  console.log(`⚠ 错误 ${allErrs.length} 条：`);
  for (const e of allErrs.slice(0, 10)) console.log('  ', JSON.stringify(e).slice(0, 300));
}
