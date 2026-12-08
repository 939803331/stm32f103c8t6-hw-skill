#!/usr/bin/env node
/**
 * 测试 02 — 从真实样例派生"纯 MCU 精简版"，并跑两道几何自检
 *
 * 读取 assets/reference-designs/rx-usb/design.json（23 器件完整样例），
 * 去掉 USB 取电 / AMS1117 LDO / nRF24L01，重新布线成 15 器件的核心板，
 * 输出 design-core-only.json，同时检查：
 *   - 不同网络的线段是否交叉
 *   - 是否有 T 型短接（端点落在别的网络线段上）
 *
 * 运行: node tests/02-derive-core-only.mjs
 * 预期: 15 器件 / 29 电源符号，交叉 0 处，T 型短接 0 处，退出码 0
 */

import { spawnSync } from 'node:child_process';

console.log('[TEST 02] 派生精简版 + 几何自检 — tools/make-core-only.mjs');

const r = spawnSync(process.execPath, ['tools/make-core-only.mjs'], { encoding: 'utf8' });
const out = (r.stdout || '') + (r.stderr || '');
process.stdout.write(out.split('\n').map((l) => (l ? '  ' + l : l)).join('\n'));

const m = out.match(/(\d+)\s*器件\s*\/\s*(\d+)\s*电源符号/);
const cross = out.match(/交叉\s*(\d+)\s*处/);
const tee = out.match(/T 型短接\s*(\d+)\s*处/);

const checks = [
  { name: '退出码为 0', ok: r.status === 0 },
  { name: '器件数 = 15', ok: m ? Number(m[1]) === 15 : false, got: m ? m[1] : '-' },
  { name: '电源符号数 = 29', ok: m ? Number(m[2]) === 29 : false, got: m ? m[2] : '-' },
  { name: '交叉 0 处', ok: cross ? Number(cross[1]) === 0 : false, got: cross ? cross[1] : '-' },
  { name: 'T 型短接 0 处', ok: tee ? Number(tee[1]) === 0 : false, got: tee ? tee[1] : '-' },
];

console.log('');
for (const c of checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.name}${c.got !== undefined ? `（实测 ${c.got}）` : ''}`);

const pass = checks.every((c) => c.ok);
console.log(`\n结果: ${pass ? 'PASS' : 'FAIL'}`);
process.exit(pass ? 0 : 1);
