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
const flat = [];
const walk = (n) => {
  if (!n) return;
  if (Array.isArray(n)) { n.forEach(walk); return; }
  if (n.list) { walk(n.list); return; }
  if (n.errorType) flat.push({
    t: n.errorType + '/' + (n.errorObjType || ''),
    a: n.obj1 && n.obj1.suffix ? n.obj1.suffix : '',
    b: n.obj2 && n.obj2.suffix ? n.obj2.suffix : '',
  });
};
walk(r);
const by = {};
for (const e of flat) by[e.t] = (by[e.t] || 0) + 1;
return JSON.stringify({ total: flat.length, by, sample: flat.slice(0, 14) });
`;

const r = await exec(code);
if (!r.success) { console.log('ERR', JSON.stringify(r).slice(0, 400)); process.exit(0); }
const d = JSON.parse(r.result);
console.log(`DRC 总计 ${d.total} 项`);
for (const [k, v] of Object.entries(d.by)) console.log(`  ${k}: ${v}`);
console.log('\n样例:');
for (const e of d.sample) console.log(`  ${e.a}  ⨯  ${e.b}`);
