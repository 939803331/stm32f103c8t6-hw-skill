import { writeFileSync } from 'node:fs';

const OUT = process.argv[2] || 'page.png';
const TYPE = process.argv[3] || 'PNG';

const code = `
const f = await eda.sch_ManufactureData.getExportDocumentFile("page", ${JSON.stringify(TYPE)}, { theme: "Default", lineWidth: "Default", displayAttributesAsMenu: false, size: "Original Size" }, "Current Schematic Page");
if (!f) return "NO_FILE";
const buf = new Uint8Array(await f.arrayBuffer());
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
if (!j.success) { console.error('x', JSON.stringify(j).slice(0, 600)); process.exit(1); }
if (j.result === 'NO_FILE') { console.error('x 导出返回空'); process.exit(1); }
const buf = Buffer.from(j.result, 'base64');
writeFileSync(OUT, buf);
console.log('saved', OUT, buf.length, 'bytes');
