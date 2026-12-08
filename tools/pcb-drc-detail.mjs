const exec = async (code) => {
  const r = await fetch('http://localhost:49620/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return r.json();
};

const code = `
const r = await eda.pcb_Drc.check(false, false, true);
const out = [];
const walk = (node) => {
  if (!node) return;
  if (Array.isArray(node)) { node.forEach(walk); return; }
  if (node.list) { walk(node.list); return; }
  if (node.errorType === 'Clearance Error' && node.errorObjType === 'SMD Pad to SMD Pad') {
    out.push({
      a: node.obj1 && node.obj1.suffix ? node.obj1.suffix : '',
      b: node.obj2 && node.obj2.suffix ? node.obj2.suffix : '',
      x: node.pos ? Math.round(node.pos.x * 10) / 10 : null,
      y: node.pos ? Math.round(node.pos.y * 10) / 10 : null,
      d: node.errData && node.errData.minDistance !== undefined ? node.errData.minDistance : null,
    });
  }
};
walk(r);
return JSON.stringify(out);
`;

const r = await exec(code);
if (!r.success) { console.log('ERR', JSON.stringify(r).slice(0, 300)); process.exit(0); }
const list = JSON.parse(r.result);
console.log(`SMD Pad to SMD Pad: ${list.length} 处`);
for (const e of list) console.log(`  ${e.a}  ⨯  ${e.b}  @(${e.x},${e.y}) dist=${e.d}`);
