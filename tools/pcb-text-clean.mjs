#!/usr/bin/env node
/**
 * pcb-text-clean.mjs — 名称文字水平摆放，躲开焊盘与相邻文字
 * 前置: 先跑 pcb-show-name.mjs（把位号换成名称）
 * 用法: node tools/pcb-text-clean.mjs
 */
const exec = async (code) => {
  const r = await fetch('http://localhost:49620/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return r.json();
};

const code = `
const comps = await eda.pcb_PrimitiveComponent.getAll();
const u3p = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(comps.find(c => c.getState_Designator() === 'STM32F103C8T6').getState_PrimitiveId());
const OX = u3p[0].getState_X() + 108.3, OY = u3p[0].getState_Y() + 167.4;
const items = [];
for (const c of comps) {
  const d = c.getState_Designator();
  const cx = c.getState_X(), cy = c.getState_Y();
  const padList = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(c.getState_PrimitiveId());
  items.push({ id: c.getState_PrimitiveId(), d, cx, cy, pads: (padList || []).map(p => ({ x: p.getState_X(), y: p.getState_Y() })) });
}
// 长名称先放，避免被短名称挤到没位置
items.sort((a, b) => String(b.d).length - String(a.d).length);
const allPads = items.flatMap(i => i.pads);

const MANUAL_POS = {
  '0,0': [0, 250],            // U3 STM32F103C8T6
  '-120,460': [-120, 560],    // H3 SWD
  '285,108': [285, 200],      // C8 100nF
  '320,30': [420, 30],        // R9 10k
  '-108,285': [-108, 390],    // C9 100nF
  '-285,-108': [-285, -210],  // C10 100nF
  '49,-285': [49, -400],      // C11 100nF
  '0,-480': [0, -590],        // X1 8MHz
  '-160,-520': [-200, -630],  // C15 12pF
  '180,-480': [230, -590],    // C16 12pF
  '-180,-380': [-290, -450],  // R8 10k
  '160,-380': [260, -440],    // C5 10k
  '-360,-460': [-450, -550],  // SW1 RESET
  '-360,-29': [-500, -29],    // H2 BOOT0
  '-240,-260': [-350, -300],  // R10 10k
};
const placed = [];
const overlap = (a, b) => !(a.x2 < b.x1 || b.x2 < a.x1 || a.y2 < b.y1 || b.y2 < a.y1);
const nearPad = (box, pads) => pads.some(p => p.x > box.x1 - 12 && p.x < box.x2 + 12 && p.y > box.y1 - 12 && p.y < box.y2 + 12);

const dirs = [];
for (const dist of [100, 140, 180, 220]) {
  for (const [ux, uy] of [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]]) {
    const norm = Math.SQRT1_2;
    dirs.push(ux && uy ? [ux * dist * norm, uy * dist * norm] : [ux * dist, uy * dist]);
  }
}

let done = 0; const errs = [];
for (const it of items) {
  let attrs = [];
  try { attrs = await eda.pcb_PrimitiveAttribute.getAll(it.id); } catch (e) {}
  const des = attrs.find(a => a.getState_Key() === 'Designator');
  const nm = attrs.find(a => a.getState_Key() === 'Name');
  if (!des) continue;

  // 隐藏重复的 Name 属性，避免双份文字
  if (nm) {
    try { await eda.pcb_PrimitiveAttribute.modify(nm, { valueVisible: false }); } catch (e) {}
  }

  const label = String(it.d || '');
  const w = Math.max(24, label.length * 6.5 + 8);
  const MANUAL = {
    'STM32F103C8T6': [0, 250], 'SWD': [-120, 560],
    '100nF': null, '10k': null, '12pF': null,
  };
  // 按元件中心坐标逐个指定（相对 U3 中心，mil）
  const POS = {
    1654: { 100: [0, 250], '100nF': [0, 250] },
  };
  let best = null;
  for (const [dx, dy] of dirs) {
    const x = it.cx + dx, y = it.cy + dy;
    const box = { x1: x - w / 2, x2: x + w / 2, y1: y - 8, y2: y + 8 };
    if (nearPad(box, allPads)) continue;
    if (placed.some(b => overlap(box, b))) continue;
    best = { x, y, box };
    break;
  }
  if (!best) {
    // 退路：放上方最远处
    best = { x: it.cx, y: it.cy - 170, box: { x1: it.cx - w / 2, x2: it.cx + w / 2, y1: it.cy - 178, y2: it.cy - 162 } };
  }
  // 手工覆盖：按当前元件中心（相对 U3）查表
  const rx = it.cx - OX, ry = it.cy - OY;
  const manual = (() => {
    const key = String(Math.round(rx)) + ',' + String(Math.round(ry));
    return MANUAL_POS[key] || null;
  })();
  if (manual) best = { x: OX + manual[0], y: OY + manual[1], box: { x1: OX + manual[0] - w / 2, x2: OX + manual[0] + w / 2, y1: OY + manual[1] - 8, y2: OY + manual[1] + 8 } };
  try {
    const r = await eda.pcb_PrimitiveAttribute.modify(des, { rotation: 0, x: best.x, y: best.y, valueVisible: true });
    if (r) { placed.push(best.box); done++; }
    else errs.push([it.d, 'modify null']);
  } catch (e) { errs.push([it.d, String(e).slice(0, 50)]); }
}
await eda.pcb_Document.save();
return JSON.stringify({ done, errs: errs.slice(0, 8) });
`;

const r = await exec(code);
if (!r.success) { console.error('ERR', JSON.stringify(r).slice(0, 400)); process.exit(1); }
const d = JSON.parse(r.result);
console.log(`· 名称文字水平摆放 ${d.done} 个，失败 ${d.errs.length}`);
for (const e of d.errs) console.log('  ', JSON.stringify(e));
