#!/usr/bin/env node
/**
 * 测试 01 — 蓝图校验（纯本地，不需要 EDA）
 *
 * 校验 assets/mcu-core.blueprint.json 的 8 类硬性规则：
 * 电源脚齐全、每个 VDD 独立去耦、BOOT0 下拉、SWD 引出等。
 *
 * 运行: node tests/01-validate-blueprint.mjs
 * 预期: 8 项全部 PASS，退出码 0
 */

import { spawnSync } from 'node:child_process';

console.log('[TEST 01] 蓝图校验 — assets/mcu-core.blueprint.json');

const r = spawnSync(process.execPath, ['scripts/validate-blueprint.mjs', 'assets/mcu-core.blueprint.json'], {
  encoding: 'utf8',
});
const out = (r.stdout || '') + (r.stderr || '');
process.stdout.write(out.split('\n').map((l) => (l ? '  ' + l : l)).join('\n'));

const okExit = r.status === 0;
const noErr = /错误\s*0/.test(out);
const pass = okExit && noErr;

console.log(`\n结果: ${pass ? 'PASS' : 'FAIL'}（退出码 ${r.status}，错误数 ${noErr ? 0 : '非 0'}）`);
process.exit(pass ? 0 : 1);
