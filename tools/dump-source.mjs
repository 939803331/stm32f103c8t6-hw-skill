import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const OUT = resolve(process.argv[2] || 'assets/reference-designs/rx-usb/source.esch');

const code = `const s = await eda.sys_FileManager.getDocumentSource();
return s === undefined ? 'undefined' : s;`;

const r = await fetch('http://localhost:49620/execute', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ code }),
});
const j = await r.json();
if (!j.success) {
  console.error('x 失败:', JSON.stringify(j).slice(0, 800));
  process.exit(1);
}
const src = j.result;
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, src, 'utf8');
console.log('chars:', src.length);
console.log('head:', JSON.stringify(src.slice(0, 400)));
console.log('->', OUT);
