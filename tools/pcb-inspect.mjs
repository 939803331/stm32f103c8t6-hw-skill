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
const out = [];
for (const c of comps) {
  const d = c.getState_Designator();
  let attrs = [];
  try { attrs = await eda.pcb_PrimitiveAttribute.getAll(c.getState_PrimitiveId()); } catch (e) {}
  out.push({ d, x: c.getState_X(), y: c.getState_Y(), rot: c.getState_Rotation(), attrs: (attrs || []).filter(a => ['Designator', 'Name', 'Value'].includes(a.getState_Key())).map(a => ({ k: a.getState_Key(), v: a.getState_Value(), x: a.getState_X(), y: a.getState_Y(), rot: a.getState_Rotation(), vis: a.getState_ValueVisible() })) });
}
return JSON.stringify(out);
`;

const r = await exec(code);
if (!r.success) { console.log('ERR', JSON.stringify(r).slice(0, 400)); process.exit(0); }
const list = JSON.parse(r.result);
for (const c of list) {
  console.log(`${c.d} (${c.x.toFixed(0)},${c.y.toFixed(0)}) rot${c.rot}`);
  for (const a of c.attrs) console.log(`   ${a.k}: "${a.v}" @(${a.x},${a.y}) rot${a.rot} vis=${a.vis}`);
}
