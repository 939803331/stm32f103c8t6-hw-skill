const exec = async (code) => {
  const r = await fetch('http://localhost:49620/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return r.json();
};

const code = `
const comps = await eda.sch_PrimitiveComponent.getAll();
const items = [];
for (const c of comps) {
  const id = c.getState_PrimitiveId();
  const bbox = await eda.sch_Primitive.getPrimitivesBBox([id]);
  items.push({
    id,
    type: c.getState_ComponentType(),
    desg: c.getState_Designator() || c.getState_Net() || '',
    x: c.getState_X(), y: c.getState_Y(),
    bbox,
  });
}
return JSON.stringify(items);
`;

const j = await exec(code);
if (!j.success) { console.error('x', JSON.stringify(j).slice(0, 400)); process.exit(1); }
const items = JSON.parse(j.result);

const boxes = items.filter((i) => i.bbox && i.type !== 'sheet' && !/Drawing-Symbol/.test(i.desg));
const overlap = (a, b) => !(a.maxX <= b.minX || b.maxX <= a.minX || a.maxY <= b.minY || b.maxY <= a.minY);

const hits = [];
for (let i = 0; i < boxes.length; i++) {
  for (let k = i + 1; k < boxes.length; k++) {
    const A = boxes[i].bbox, B = boxes[k].bbox;
    if (overlap(A, B)) {
      const ox = Math.min(A.maxX, B.maxX) - Math.max(A.minX, B.minX);
      const oy = Math.min(A.maxY, B.maxY) - Math.max(A.minY, B.minY);
      hits.push({ a: boxes[i].desg, b: boxes[k].desg, overlapX: +ox.toFixed(1), overlapY: +oy.toFixed(1), aBox: [A.minX, A.minY, A.maxX, A.maxY], bBox: [B.minX, B.minY, B.maxX, B.maxY] });
    }
  }
}

console.log('图元数（不含图框）:', boxes.length);
console.log('重叠对数:', hits.length);
for (const h of hits) console.log(`  ${h.a} ⨯ ${h.b}  (x ${h.overlapX} / y ${h.overlapY})  A=[${h.aBox.join(',')}] B=[${h.bBox.join(',')}]`);

// 打印每个元素 bbox 便于人工核
console.log('\n位号  bbox(x1,y1,x2,y2)');
for (const b of boxes.sort((p, q) => (p.desg || '').localeCompare(q.desg || ''))) {
  console.log(`  ${String(b.desg).padEnd(6)} ${b.bbox.minX.toFixed(0)},${b.bbox.minY.toFixed(0)} → ${b.bbox.maxX.toFixed(0)},${b.bbox.maxY.toFixed(0)}`);
}
