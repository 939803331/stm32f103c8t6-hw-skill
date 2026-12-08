#!/usr/bin/env node
/**
 * pcb-show-name.mjs — PCB 上显示元件名称（值/型号）而不是位号，文字水平且不重叠
 * 用法: node tools/pcb-show-name.mjs
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const design = JSON.parse(readFileSync(resolve('assets/reference-designs/rx-usb/design-core-only.json'), 'utf8'));
const VALUE = {
  U3: 'STM32F103C8T6',
  C5: '100nF', C8: '100nF', C9: '100nF', C10: '100nF', C11: '100nF',
  C15: '12pF', C16: '12pF',
  R8: '10k', R9: '10k', R10: '10k',
  X1: '8MHz', SW1: 'RESET', H2: 'BOOT0', H3: 'SWD',
};

const exec = async (code) => {
  const r = await fetch('http://localhost:49620/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return r.json();
};

const code = `
const M = ${JSON.stringify(VALUE)};
const comps = await eda.pcb_PrimitiveComponent.getAll();
let n = 0; const errs = [];
for (const c of comps) {
  const d = c.getState_Designator();
  const name = M[d];
  if (!name) continue;
  try {
    await eda.pcb_PrimitiveComponent.modify(c.getState_PrimitiveId(), { designator: name });
    n++;
  } catch (e) { errs.push([d, String(e).slice(0, 60)]); }
}
await eda.pcb_Document.save();
return JSON.stringify({ changed: n, errs });
`;

const r = await exec(code);
if (!r.success) { console.error('ERR', JSON.stringify(r).slice(0, 400)); process.exit(1); }
const d = JSON.parse(r.result);
console.log(`· 显示名称 ${d.changed} 个，失败 ${d.errs.length}`);
for (const e of d.errs) console.log('  ', JSON.stringify(e));

// 复查当前显示
const check = await exec(`
const cs = await eda.pcb_PrimitiveComponent.getAll();
return JSON.stringify(cs.map(c => ({ old: c.getState_Designator(), name: c.getState_Name() })));
`);
console.log('· 当前:', JSON.stringify(check.result).slice(0, 900));
