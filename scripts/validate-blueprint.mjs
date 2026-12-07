#!/usr/bin/env node
/**
 * validate-blueprint.mjs
 * 校验 STM32F103C8T6 最小系统蓝图是否满足「能一次点亮」的硬性条件。
 *
 * 用法:
 *   node scripts/validate-blueprint.mjs assets/mcu-core.blueprint.json
 *   node scripts/validate-blueprint.mjs assets/mcu-core.blueprint.json --json
 *
 * 退出码: 0 = 全部通过(可含警告) / 1 = 存在 error / 2 = 文件或格式错误
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REQUIRED_PINS = {
  'U1.1': 'VBAT',
  'U1.7': 'NRST',
  'U1.8': 'VSSA',
  'U1.9': 'VDDA',
  'U1.23': 'VSS_1',
  'U1.24': 'VDD_1',
  'U1.35': 'VSS_2',
  'U1.36': 'VDD_2',
  'U1.47': 'VSS_3',
  'U1.48': 'VDD_3',
  'U1.44': 'BOOT0',
};

const VDD_PINS = ['U1.24', 'U1.36', 'U1.48'];
const VSS_PINS = ['U1.23', 'U1.35', 'U1.47'];
const SWD_PINS = { 'U1.34': 'SWDIO', 'U1.37': 'SWCLK' };
const POWER_NETS = new Set(['+3V3', 'GND', 'VDDA', 'VDD', 'VCC']);

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const asJson = args.includes('--json');

if (!file) {
  console.error('用法: node scripts/validate-blueprint.mjs <blueprint.json> [--json]');
  process.exit(2);
}

let bp;
try {
  bp = JSON.parse(readFileSync(resolve(file), 'utf8'));
} catch (e) {
  console.error(`读取失败: ${e.message}`);
  process.exit(2);
}

const errors = [];
const warnings = [];
const passes = [];

const err = (id, msg, hint) => errors.push({ id, msg, hint });
const warn = (id, msg, hint) => warnings.push({ id, msg, hint });
const pass = (id, msg) => passes.push({ id, msg });

/* ---------- 1. 结构检查 ---------- */
if (!Array.isArray(bp.components) || bp.components.length === 0) {
  err('FMT-01', '蓝图缺少 components', '至少要有 U1 和去耦电容');
}
if (!Array.isArray(bp.nets) || bp.nets.length === 0) {
  err('FMT-02', '蓝图缺少 nets', '网络表是复用的核心，必须存在');
}
if (errors.length) report();

/* ---------- 2. 按 options 裁剪 ---------- */
const options = bp.options ?? {};
const isEnabled = (o) => !o.optional || options[o.optionKey] === true;

const comps = bp.components.filter(isEnabled);
const compByRef = new Map(comps.map((c) => [c.ref, c]));
const enabledRefs = new Set(compByRef.keys());

// 引脚归属网络: "U1.24" -> "+3V3"
const pinNet = new Map();
const netPins = new Map();

for (const net of bp.nets) {
  if (!isEnabled(net)) continue;
  netPins.set(net.name, []);
  for (const p of net.pins ?? []) {
    const ref = p.split('.')[0];
    if (!enabledRefs.has(ref)) continue;
    if (pinNet.has(p)) {
      warn('NET-01', `引脚 ${p} 同时出现在网络 ${pinNet.get(p)} 与 ${net.name}`, '同一脚不能挂两个网络');
    }
    pinNet.set(p, net.name);
    netPins.get(net.name).push(p);
  }
}

const netOf = (pin) => pinNet.get(pin) ?? null;

/** 取某元件在某网络中的引脚列表 */
const pinsInNet = (ref, netName) => (netPins.get(netName) ?? []).filter((p) => p.startsWith(ref + '.'));

/** 取元件除指定脚外的另一只脚所在网络 */
const otherPinNet = (ref, pin) => {
  const all = comps.find((c) => c.ref === ref);
  if (!all) return null;
  const netsTouched = new Set();
  for (const [p, n] of pinNet) {
    if (p.startsWith(ref + '.')) netsTouched.add(p + '@' + n);
  }
  for (const entry of netsTouched) {
    const [p, n] = entry.split('@');
    if (p !== pin) return n;
  }
  return null;
};

/* ---------- 3. 电源类 ---------- */
const missing = Object.entries(REQUIRED_PINS).filter(([pin]) => !netOf(pin));
if (missing.length === 0) {
  pass('PWR-01', '11 个电源/特殊脚全部有网络');
} else {
  err(
    'PWR-01',
    `有 ${missing.length} 个必接脚悬空: ${missing.map(([p, n]) => `${p}(${n})`).join(', ')}`,
    'VBAT / VDDA / VSSA 悬空会导致不启动，必须接'
  );
}

const vddUnconnected = VDD_PINS.filter((p) => !netOf(p));
if (vddUnconnected.length) {
  err('PWR-03', `VDD 未见网络: ${vddUnconnected.join(', ')}`, '三个 VDD 都要接 3.3V');
}

const decoupling = bp.decoupling ?? [];
const vddWithoutCap = VDD_PINS.filter((pin) => {
  const entry = decoupling.find((d) => d.pin === pin);
  if (!entry) return true;
  const cap = compByRef.get(entry.cap);
  if (!cap) return true;
  return cap.value?.toUpperCase().replace('μ', 'u') !== '100NF';
});
if (vddWithoutCap.length === 0 && decoupling.length) {
  pass('PWR-02', '每个 VDD 都有独立 100nF 去耦');
} else if (!decoupling.length) {
  err('PWR-02', '蓝图没有 decoupling 声明', '每个 VDD 引脚必须各配一个 100nF');
} else {
  err('PWR-02', `以下 VDD 缺 100nF 去耦: ${vddWithoutCap.join(', ')}`, '不许几个脚共用一个电容');
}

const tooFar = decoupling.filter((d) => {
  const cap = compByRef.get(d.cap);
  const is100n = cap?.value?.toUpperCase().replace('μ', 'u') === '100NF';
  return is100n && d.maxDistanceMm > 3;
});
if (tooFar.length) {
  warn('PWR-04', `以下 100nF 声明距离 >3mm: ${tooFar.map((d) => d.cap).join(', ')}`, '100nF 超过 2mm 基本失效');
}

/* ---------- 4. 复位 ---------- */
const nrstNet = netOf('U1.7');
if (nrstNet) {
  const res = (netPins.get(nrstNet) ?? [])
    .filter((p) => p.startsWith('R'))
    .map((p) => p.split('.')[0]);
  const pullsUp = res.some((r) => otherPinNet(r, `${r}.1`) === '+3V3' || otherPinNet(r, `${r}.2`) === '+3V3');
  pullsUp ? pass('RST-01', 'NRST 有上拉到 +3V3') : err('RST-01', 'NRST 缺上拉电阻', '10k 上拉到 3.3V，内部弱上拉不够');

  const caps = (netPins.get(nrstNet) ?? []).filter((p) => p.startsWith('C'));
  caps.length ? pass('RST-02', 'NRST 有对地电容') : err('RST-02', 'NRST 缺 100nF 对地电容', '抗干扰用，过大(>1uF)会导致 SWD 连不上');
}

/* ---------- 5. BOOT0 ---------- */
const bootNet = netOf('U1.44');
if (bootNet) {
  const res = (netPins.get(bootNet) ?? []).filter((p) => p.startsWith('R')).map((p) => p.split('.')[0]);
  const pullsDown = res.some((r) => otherPinNet(r, `${r}.1`) === 'GND' || otherPinNet(r, `${r}.2`) === 'GND');
  pullsDown
    ? pass('BOOT-01', 'BOOT0 有下拉到 GND')
    : err('BOOT-01', 'BOOT0 缺下拉电阻', '悬空是「偶发不进 Flash」的头号原因，10k 到 GND 必装');
}

/* ---------- 6. 时钟 ---------- */
const hseIn = netOf('U1.5');
const hseOut = netOf('U1.6');
if (options.hse !== false) {
  if (!hseIn || !hseOut) {
    err('CLK-01', 'HSE 引脚 PD0/PD1 未接晶振', 'USB/CAN 必须用 HSE；不用则在 options 里关掉 hse');
  } else {
    const capA = (netPins.get(hseIn) ?? []).some((p) => p.startsWith('C'));
    const capB = (netPins.get(hseOut) ?? []).some((p) => p.startsWith('C'));
    capA && capB
      ? pass('CLK-01', 'HSE 两侧各有负载电容')
      : err('CLK-01', 'HSE 负载电容不全', 'C = 2 x (CL - Cstray)，两侧各一个');
    const xtals = [...(netPins.get(hseIn) ?? []), ...(netPins.get(hseOut) ?? [])].filter((p) => p.startsWith('Y'));
    xtals.length >= 2 ? null : err('CLK-02', '晶振未同时连到 OSC_IN 和 OSC_OUT', '两颗脚都要接同一个晶振');
  }
}

/* ---------- 7. SWD ---------- */
const swdOk = Object.entries(SWD_PINS).every(([pin]) => {
  const n = netOf(pin);
  if (!n) return false;
  return (netPins.get(n) ?? []).some((p) => p.startsWith('J'));
});
swdOk
  ? pass('DBG-01', 'SWDIO/SWCLK 已引到排针')
  : err('DBG-01', 'SWD 没有引到连接器', 'PA13/PA14 必须引出，否则只能靠 ISP 救砖');

for (const [pin, netName] of Object.entries(SWD_PINS)) {
  const n = netOf(pin);
  if (n && n !== netName) {
    warn('DBG-02', `${pin} 挂在网络 ${n} 上（期望 ${netName}）`, 'SWD 脚被复用前必须确认已关 JTAG 或不再需要调试');
  }
}

/* ---------- 8. VDDA ---------- */
const vddaNet = netOf('U1.9');
if (vddaNet) {
  const hasFilter = (netPins.get(vddaNet) ?? []).some((p) => p.startsWith('FB') || p.startsWith('L'));
  const hasCap = (netPins.get(vddaNet) ?? []).some((p) => p.startsWith('C'));
  hasFilter && hasCap
    ? pass('VDDA-01', 'VDDA 已做隔离 + 滤波')
    : warn('VDDA-01', 'VDDA 未做磁珠/电感隔离或滤波', '有 ADC 需求时精度会明显劣化');
}

/* ---------- 9. 网络可读性 ---------- */
const unnamed = bp.nets.filter((n) => isEnabled(n) && /^N\d+|Net-?\(/i.test(n.name));
if (unnamed.length) {
  warn('NET-02', `有 ${unnamed.length} 个自动命名网络: ${unnamed.map((n) => n.name).slice(0, 5).join(', ')}`, '手工网络名一旦变化就失去可移植性');
}

/* ---------- 10. 交叉检查：同一网络不应同时含 3V3 与 GND 类元件 ---------- */
for (const [name, pins] of netPins) {
  if (POWER_NETS.has(name)) continue;
  const has3v3 = pins.some((p) => netOf(p) === '+3V3');
  if (has3v3) warn('NET-03', `网络 ${name} 与 +3V3 同名脚混用`, '检查是否短路');
}

report();

function report() {
  const total = passes.length + errors.length + warnings.length;
  if (asJson) {
    console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings, passes }, null, 2));
    process.exit(errors.length ? 1 : 0);
  }

  console.log(`\n蓝图校验: ${bp.module ?? '(未命名)'} v${bp.version ?? '?'}`);
  console.log(`检查项合计 ${total}  |  通过 ${passes.length}  警告 ${warnings.length}  错误 ${errors.length}\n`);

  for (const p of passes) console.log(`  [PASS] ${p.id}  ${p.msg}`);
  for (const w of warnings) {
    console.log(`  [WARN] ${w.id}  ${w.msg}`);
    if (w.hint) console.log(`         -> ${w.hint}`);
  }
  for (const e of errors) {
    console.log(`  [FAIL] ${e.id}  ${e.msg}`);
    if (e.hint) console.log(`         -> ${e.hint}`);
  }

  if (errors.length === 0) {
    console.log(`\n结果: 通过。可以进入放置/画板阶段。\n`);
  } else {
    console.log(`\n结果: 未通过（${errors.length} 个硬性错误）。改完蓝图再跑一次。\n`);
  }
  process.exit(errors.length ? 1 : 0);
}
