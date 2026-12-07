import { writeFileSync } from 'node:fs';

const OUT = process.argv[2] || 'snapshot.png';
const TAB = process.argv[3] || '4918dac6045d3308@7e9b5a24c99940fd8f21e245313b51ff';

const code = `await eda.dmt_EditorControl.activateDocument(${JSON.stringify(TAB)});
await new Promise(r=>setTimeout(r,500));
await eda.dmt_EditorControl.zoomToAllPrimitives(${JSON.stringify(TAB)});
await new Promise(r=>setTimeout(r,1800));
const blob = await eda.dmt_EditorControl.getCurrentRenderedAreaImage(${JSON.stringify(TAB)});
if (!blob) return 'NO_BLOB';
const buf = new Uint8Array(await blob.arrayBuffer());
let s = '';
const CH = 0x8000;
for (let i = 0; i < buf.length; i += CH) s += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
return btoa(s);`;

const r = await fetch('http://localhost:49620/execute', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ code }),
});
const j = await r.json();
if (!j.success) { console.error('x', JSON.stringify(j).slice(0, 400)); process.exit(1); }
if (j.result === 'NO_BLOB') { console.error('x 无图像'); process.exit(1); }
const buf = Buffer.from(j.result, 'base64');
writeFileSync(OUT, buf);
console.log('saved', OUT, buf.length, 'bytes');
