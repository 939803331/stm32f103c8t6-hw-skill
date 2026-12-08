#!/usr/bin/env node
/**
 * pcb-text-clean.mjs — 固定位置摆放名称 + 重叠自检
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
const u3 = comps.find(c => c.getState_Designator() === 'STM32F103C8T6');
const up = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(u3.getState_PrimitiveId());
const OX = up[0].getState_X() + 108.3, OY = up[0].getState_Y() + 167.4;

// 名称 + 文字位置（相对 U3 中心，mil）；按元件中心坐标识别
const SPEC = {
  '0,0':          ['STM32F103C8T6',     0,  250],
  '-120,460':     ['SWD',            -120,  560],
  '285,108':      ['100nF',           380,  190],
  '320,29':       ['10k',             420,   29],
  '-108,285':     ['100nF',          -380,  300],
  '-285,-108':    ['100nF',          -285, -210],
  '49,-285':      ['100nF',            49, -400],
  '160,-380':     ['100nF',           260, -440],
  '0,-480':       ['8MHz',              0, -590],
  '-160,-520':    ['12pF',           -200, -630],
  '180,-480':     ['12pF',            230, -590],
  '-180,-380':    ['10k',            -290, -450],
  '-360,-460':    ['RESET',          -450, -550],
  '-360,-29':     ['BOOT0',          -490, -120],
  '-240,-260':    ['10k',            -350, -300],
};
const placed = [];
let done = 0, fixed = 0; const errs = [];
for (const c of comps) {
  const cx = c.getState_X(), cy = c.getState_Y();
  const key = String(Math.round(cx - OX)) + ',' + String(Math.round(cy - OY));
  const spec = SPEC[key];
  if (!spec) continue;
  const [want, px, py] = spec;
  const attrs = await eda.pcb_PrimitiveAttribute.getAll(c.getState_PrimitiveId());
  const des = attrs.find(a => a.getState_Key() === 'Designator');
  const nm = attrs.find(a => a.getState_Key() === 'Name');
  if (nm) { try { await eda.pcb_PrimitiveAttribute.modify(nm, { valueVisible: false }); } catch (e) {} }
  if (!des) continue;
  const cur = String(des.getState_Value() || '');
  if (cur !== want) {
    try { await eda.pcb_PrimitiveAttribute.modify(des, { value: want }); fixed++; } catch (e) {}
  }
  try {
    await eda.pcb_PrimitiveAttribute.modify(des, { rotation: 0, x: OX + px, y: OY + py, valueVisible: true });
    placed.push({ want, x: px, y: py, w: Math.max(60, want.length * 14 + 20), h: 26 });
    done++;
  } catch (e) { errs.push([key, String(e).slice(0, 50)]); }
}
await eda.pcb_Document.save();

// 重叠自检
const hits = [];
for (let i = 0; i < placed.length; i++) {
  for (let j = i + 1; j < placed.length; j++) {
    const a = placed[i], b = placed[j];
    const ax1 = a.x - a.w/2, ax2 = a.x + a.w/2, ay1 = a.y - a.h/2, ay2 = a.y + a.h/2;
    const bx1 = b.x - b.w/2, bx2 = b.x + b.w/2, by1 = b.y - b.h/2, by2 = b.y + b.h/2;
    if (ax1 < bx2 && bx1 < ax2 && ay1 < by2 && by1 < ay2) {
      hits.push(a.want + ' ⨯ ' + b.want);
    }
  }
}
return JSON.stringify({ done, fixed, errs: errs.slice(0, 8), overlaps: hits });
`;

const r = await exec(code);
if (!r.success) { console.error('ERR', JSON.stringify(r).slice(0, 500)); process.exit(1); }
const d = JSON.parse(r.result);
console.log(`· 名称摆放 ${d.done} 个，修复 ${d.fixed} 个，失败 ${d.errs.length}`);
console.log(`· 文字框重叠 ${d.overlaps.length} 处`);
for (const h of d.overlaps) console.log('  ⚠', h);
for (const e of d.errs) console.log('  ✗', JSON.stringify(e));
