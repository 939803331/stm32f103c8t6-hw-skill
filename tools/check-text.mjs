/**
 * check-text.mjs — 检测文字（位号/值/型号、注释）与电源符号图形是否压在导线上
 * 用法: node tools/check-text.mjs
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
const comps = await eda.sch_PrimitiveComponent.getAll();
const wires = await eda.sch_PrimitiveWire.getAll();
const texts = await eda.sch_PrimitiveText.getAll();
const out = { labels: [], wires: [], texts: [], flags: [] };
const safe = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
for (const c of comps) {
  const id = c.getState_PrimitiveId();
  const attrs = await eda.sch_PrimitiveAttribute.getAll(id);
  for (const a of attrs) {
    const k = a.getState_Key();
    if (k !== 'Designator' && k !== 'Name' && k !== 'Value') continue;
    const x = safe(a.getState_X()), y = safe(a.getState_Y());
    if (x === null || y === null) continue;
    if (a.getState_ValueVisible && a.getState_ValueVisible() === false) continue;
    out.labels.push({ owner: c.getState_Designator() || c.getState_Net() || '', key: k, x, y });
  }
}
for (const c of comps) {
  if (c.getState_ComponentType() !== 'netflag') continue;
  try {
    const r = await eda.sch_Primitive.getPrimitivesBBox([c.getState_PrimitiveId()]);
    if (r && typeof r.maxY === 'number') {
      out.flags.push({ net: c.getState_Net(), minX: r.minX, minY: r.minY, maxX: r.maxX, maxY: r.maxY });
    }
  } catch (e) {}
}
for (const w of wires) out.wires.push(w.getState_Line());
for (const t of texts) out.texts.push({ x: t.getState_X(), y: t.getState_Y(), c: t.getState_Content() });
return JSON.stringify(out);
`;

const j = await exec(code);
if (!j.success) { console.error('x', JSON.stringify(j).slice(0, 400)); process.exit(1); }
const d = JSON.parse(j.result);

const segs = [];
for (const line of d.wires) {
  for (let i = 0; i + 3 < line.length; i += 2) segs.push([[line[i], line[i + 1]], [line[i + 2], line[i + 3]]]);
}

const boxOf = (x, y, s) => {
  const w = Math.max(10, Math.min(28, String(s).length * 3.2));
  return { minX: x - w / 2, maxX: x + w / 2, minY: y - 4, maxY: y + 4 };
};
const hit = (b, s) => {
  const [x1, y1] = s[0], [x2, y2] = s[1];
  if (y1 === y2) return y2 > b.minY && y2 < b.maxY && Math.max(x1, x2) > b.minX && Math.min(x1, x2) < b.maxX;
  if (x1 === x2) return x1 > b.minX && x1 < b.maxX && Math.max(y1, y2) > b.minY && Math.min(y1, y2) < b.maxY;
  return false;
};

const bad = [];
for (const l of d.labels) {
  const b = boxOf(l.x, l.y, l.key === 'Designator' ? 'XXXX' : 'XXXXXX');
  if (segs.some((s) => hit(b, s))) bad.push({ kind: 'label-on-wire', who: `${l.owner}.${l.key}`, at: [l.x, l.y] });
}
for (const t of d.texts) {
  const b = boxOf(t.x, t.y, t.c);
  if (segs.some((s) => hit(b, s))) bad.push({ kind: 'text-on-wire', who: t.c, at: [t.x, t.y] });
}

// 电源符号图形压线
const segHitsBox = (b, s) => {
  const [x1, y1] = s[0], [x2, y2] = s[1];
  if (y1 === y2) return y2 > b.minY && y2 < b.maxY && Math.max(x1, x2) > b.minX && Math.min(x1, x2) < b.maxX;
  if (x1 === x2) return x1 > b.minX && x1 < b.maxX && Math.max(y1, y2) > b.minY && Math.min(y1, y2) < b.maxY;
  return false;
};
for (const f of d.flags || []) {
  if (segs.some((s) => segHitsBox(f, s))) bad.push({ kind: 'flag-on-wire', who: f.net, at: [Math.round((f.minX + f.maxX) / 2), Math.round((f.minY + f.maxY) / 2)] });
}

console.log(`标签 ${d.labels.length} 个、注释 ${d.texts.length} 条、电源符号 ${(d.flags || []).length} 个，压线 ${bad.length} 处`);
for (const b of bad) console.log('  ', JSON.stringify(b));
