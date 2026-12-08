/**
 * pcb-text-upright.mjs — 把 PCB 上所有元件属性文字（位号/值/型号）改成水平
 * 用法: node tools/pcb-text-upright.mjs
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
let n = 0; const errs = [];
for (const c of comps) {
  const id = c.getState_PrimitiveId();
  let attrs = [];
  try { attrs = await eda.sch_PrimitiveAttribute.getAll(id); } catch (e) {}
  if (!attrs || !attrs.length) {
    try { attrs = await eda.pcb_PrimitiveAttribute.getAll(id); } catch (e) {}
  }
  for (const a of attrs || []) {
    const k = a.getState_Key ? a.getState_Key() : '';
    if (k !== 'Designator' && k !== 'Name' && k !== 'Value') continue;
    try {
      await eda.sch_PrimitiveAttribute.modify(a, { rotation: 0 });
      n++;
    } catch (e) {
      try { await eda.pcb_PrimitiveAttribute.modify(a, { rotation: 0 }); n++; }
      catch (e2) { errs.push([c.getState_Designator(), k, String(e2).slice(0, 50)]); }
    }
  }
}
await eda.pcb_Document.save();
return JSON.stringify({ modified: n, errs: errs.slice(0, 10) });
`;

const r = await exec(code);
if (!r.success) { console.error('ERR', JSON.stringify(r).slice(0, 400)); process.exit(1); }
const d = JSON.parse(r.result);
console.log(`· 属性文字已放正 ${d.modified} 处，失败 ${d.errs.length}`);
for (const e of d.errs) console.log('  ', JSON.stringify(e));
