const code = `
const comps = await eda.pcb_PrimitiveComponent.getAll();
const c8 = comps.find(c => c.getState_Designator() === 'C8');
const before = [];
const p0 = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(c8.getState_PrimitiveId());
for (const p of p0) before.push({ dx: +(p.getState_X() - c8.getState_X()).toFixed(1), dy: +(p.getState_Y() - c8.getState_Y()).toFixed(1), net: p.getState_Net() });

await eda.pcb_PrimitiveComponent.modify(c8.getState_PrimitiveId(), { rotation: 90 });
await new Promise(r => setTimeout(r, 600));

const c8b = (await eda.pcb_PrimitiveComponent.getAll()).find(c => c.getState_Designator() === 'C8');
const p1 = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(c8b.getState_PrimitiveId());
const after = [];
for (const p of p1) after.push({ dx: +(p.getState_X() - c8b.getState_X()).toFixed(1), dy: +(p.getState_Y() - c8b.getState_Y()).toFixed(1), net: p.getState_Net() });

await eda.pcb_PrimitiveComponent.modify(c8b.getState_PrimitiveId(), { rotation: 0 });
return JSON.stringify({ before, after, rot: c8b.getState_Rotation() });
`;

const r = await fetch('http://localhost:49620/execute', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ code }),
});
const j = await r.json();
console.log(JSON.stringify(j).slice(0, 900));
