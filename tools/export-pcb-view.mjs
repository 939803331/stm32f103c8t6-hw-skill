import { writeFileSync } from 'node:fs';

const OUT = process.argv[2] || 'assets/reference-designs/rx-usb/core-only-pcb.png';

const code = `
const active = await eda.dmt_EditorControl.getCurrentRenderedAreaImage();
if (!active) return 'NO_FILE';
if (typeof active === 'string') return active;
if (active.arrayBuffer) {
  const buf = new Uint8Array(await active.arrayBuffer());
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < buf.length; i += CH) s += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
  return btoa(s);
}
return JSON.stringify(active);
`;

const r = await fetch('http://localhost:49620/execute', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ code }),
});
const j = await r.json();
if (!j.success) { console.error('x', JSON.stringify(j).slice(0, 600)); process.exit(1); }
if (!j.result || j.result === 'NO_FILE') { console.error('x 截图返回空'); process.exit(1); }
let buf;
try { buf = Buffer.from(j.result, 'base64'); } catch (e) { console.error('x base64 解码失败', String(e)); process.exit(1); }
if (buf.length < 100) { console.error('x 截图数据过短', buf.length, j.result.slice(0, 200)); process.exit(1); }
writeFileSync(OUT, buf);
console.log('saved', OUT, buf.length, 'bytes');
