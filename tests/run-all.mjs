#!/usr/bin/env node
/**
 * 依次运行全部本地测试案例，汇总结果。
 *
 * 运行: node tests/run-all.mjs
 * 预期: 3 个案例全部 PASS，退出码 0
 *
 * 说明: 这 3 个案例都不需要嘉立创EDA 与桥接服务，纯 Node.js 即可复现。
 *      需要真机验证的端到端流程见 README「案例 4（可选）：EDA 端到端回环」。
 */

import { spawnSync } from 'node:child_process';

const CASES = [
  { id: '01', file: 'tests/01-validate-blueprint.mjs', desc: '蓝图校验（8 类硬性规则）' },
  { id: '02', file: 'tests/02-derive-core-only.mjs', desc: '派生精简版 + 几何自检（交叉 / T 型短接）' },
  { id: '03', file: 'tests/03-design-integrity.mjs', desc: '设计文件完整性（器件 / 网络 / 悬空）' },
];

console.log('STM32F103C8T6 硬件技能 — 本地测试套件');
console.log('='.repeat(56));

const results = [];
for (const c of CASES) {
  const r = spawnSync(process.execPath, [c.file], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  process.stdout.write(out.endsWith('\n') ? out : out + '\n');
  results.push({ ...c, pass: r.status === 0 });
  console.log('-'.repeat(56));
}

const passCount = results.filter((r) => r.pass).length;
console.log('');
for (const r of results) console.log(`  ${r.pass ? '✓ PASS' : '✗ FAIL'}  案例 ${r.id} — ${r.desc}`);
console.log('');
console.log(`汇总: ${passCount}/${results.length} 通过`);

process.exit(passCount === results.length ? 0 : 1);
