#!/usr/bin/env node
/**
 * place-mcu-core.js
 * 把蓝图里的 STM32F103C8T6 核心电路「落到」嘉立创EDA(EasyEDA) 专业版。
 *
 * 三种用法:
 *   1) 生成可粘贴的 EDA 代码（不连 EDA，先看代码）
 *      node scripts/easyeda/place-mcu-core.js --blueprint assets/mcu-core.blueprint.json --print
 *
 *   2) 通过桥接直接执行（需 EDA 专业版 + run-api-gateway 扩展已连接）
 *      node scripts/easyeda/place-mcu-core.js --blueprint assets/mcu-core.blueprint.json --execute
 *
 *   3) 只导出接线清单 CSV，供手工连线/核对
 *      node scripts/easyeda/place-mcu-core.js --blueprint assets/mcu-core.blueprint.json --export-netlist netlist.csv
 *
 * 前置: Node.js 18+（脚本用内置 fetch，无需 npm 依赖）
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT_RANGE = [49620, 49629];

/* ------------------------- 参数 ------------------------- */
const argv = process.argv.slice(2);
const getArg = (name, fallback = null) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const has = (name) => argv.includes(name);

const blueprintPath = getArg('--blueprint', 'assets/mcu-core.blueprint.json');
const mode = has('--execute') ? 'execute' : has('--export-netlist') ? 'export' : 'print';
const exportPath = getArg('--export-netlist');
const verbose = has('--verbose');

let bp;
try {
  bp = JSON.parse(readFileSync(resolve(blueprintPath), 'utf8'));
} catch (e) {
  console.error(`读取蓝图失败: ${e.message}`);
  process.exit(2);
}

const options = bp.options ?? {};
const enabled = (o) => !o.optional || options[o.optionKey] === true;
const comps = (bp.components ?? []).filter(enabled);

if (!comps.length) {
  console.error('蓝图里没有启用的元件');
  process.exit(2);
}

/* ------------------------- 模式 3: 导出接线清单 ------------------------- */
if (mode === 'export') {
  const refs = new Set(comps.map((c) => c.ref));
  const rows = [['Net', 'Pin', 'Component', 'Value', 'Class']];
  for (const net of bp.nets ?? []) {
    if (!enabled(net)) continue;
    for (const pin of net.pins ?? []) {
      const ref = pin.split('.')[0];
      if (!refs.has(ref)) continue;
      const comp = comps.find((c) => c.ref === ref);
      rows.push([net.name, pin, ref, comp?.value ?? '', net.class ?? '']);
    }
  }
  const csv = rows.map((r) => r.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\n');
  const out = exportPath && exportPath !== 'true' ? resolve(exportPath) : resolve('netlist.csv');
  writeFileSync(out, '\uFEFF' + csv, 'utf8');
  console.log(`已导出 ${rows.length - 1} 条引脚连接 -> ${out}`);
  process.exit(0);
}

/* ------------------------- 生成 EDA 执行代码 ------------------------- */
const plan = {
  module: bp.module,
  version: bp.version,
  components: comps.map((c) => ({
    ref: c.ref,
    device: c.device,
    value: c.value,
    x: c.x,
    y: c.y,
    rotation: c.rotation ?? 0,
    mirror: !!c.mirror,
    addIntoBom: c.addIntoBom !== false,
    addIntoPcb: c.addIntoPcb !== false,
  })),
};

const code = `(async () => {
  const plan = ${JSON.stringify(plan)};
  const doc = await eda.dmt_SelectControl.getCurrentDocumentInfo();
  const docType = doc && doc.documentType != null ? String(doc.documentType) : '';
  if (!/SCHEMATIC/i.test(docType)) {
    return { ok: false, reason: '当前活动文档不是原理图，请先打开原理图页面', docType };
  }
  const placed = [];
  for (const c of plan.components) {
    try {
      const hits = await eda.lib_Device.search(c.device, undefined, undefined, undefined, 20, 1);
      if (!hits || !hits.length) {
        placed.push({ ref: c.ref, device: c.device, status: 'not-found' });
        continue;
      }
      const prim = await eda.sch_PrimitiveComponent.create(
        hits[0], c.x, c.y, '', c.rotation, c.mirror, c.addIntoBom, c.addIntoPcb
      );
      placed.push({ ref: c.ref, id: prim && prim.primitiveId ? prim.primitiveId : null, status: prim ? 'placed' : 'failed' });
    } catch (e) {
      placed.push({ ref: c.ref, status: 'error', message: String((e && e.message) || e) });
    }
  }
  const summary = {
    ok: placed.every((p) => p.status === 'placed'),
    total: plan.components.length,
    placed: placed.filter((p) => p.status === 'placed').length,
    details: placed,
  };
  try {
    await eda.sys_Message.showToastMessage('MCU core: ' + summary.placed + '/' + summary.total + ' placed');
  } catch (e) {}
  return summary;
})()`;

/* ------------------------- 模式 1: 打印 ------------------------- */
if (mode === 'print') {
  console.log(`/* ===== 蓝图 ${bp.module} v${bp.version}: ${comps.length} 个元件 ===== */`);
  console.log('/* 用法: 打开原理图页面 -> 嘉立创EDA 桥接 POST /execute，body: {"code": "<下面的代码>"} */');
  console.log('/* 或: node scripts/easyeda/place-mcu-core.js --blueprint <bp> --execute 自动发送 */\n');
  console.log(code);
  process.exit(0);
}

/* ------------------------- 模式 2: 执行 ------------------------- */
async function findBridge() {
  for (let port = PORT_RANGE[0]; port <= PORT_RANGE[1]; port++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(600) });
      const json = await res.json();
      if (json && json.service === 'easyeda-bridge') {
        return { port, health: json };
      }
    } catch {
      /* 端口未监听，继续 */
    }
  }
  return null;
}

const bridge = await findBridge();
if (!bridge) {
  console.error('未发现 EDA 桥接服务（49620-49629）。');
  console.error('  1) 启动桥接: node <easyeda-api skill>/scripts/bridge-server.mjs');
  console.error('  2) EDA 中安装并加载 run-api-gateway 扩展: https://ext.lceda.cn/item/oshwhub/run-api-gateway');
  console.error('  3) 确认原理图页面已打开');
  console.error('也可以先用 --print 生成代码手动粘贴。');
  process.exit(3);
}

if (verbose) console.log(`桥接端口 ${bridge.port}，EDA 连接状态: ${JSON.stringify(bridge.health)}`);

if (bridge.health && bridge.health.edaConnected === false) {
  console.error('桥接在，但 EDA 客户端未连接。请确认扩展已加载。');
  process.exit(3);
}

console.log(`向 http://127.0.0.1:${bridge.port}/execute 发送放置指令（${comps.length} 个元件）...`);
const res = await fetch(`http://127.0.0.1:${bridge.port}/execute`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ code }),
  signal: AbortSignal.timeout(120000),
});

const text = await res.text();
let payload;
try {
  payload = JSON.parse(text);
} catch {
  payload = { raw: text };
}

if (!res.ok) {
  console.error(`执行失败 HTTP ${res.status}`);
  console.error(JSON.stringify(payload, null, 2));
  process.exit(1);
}

const result = payload.result ?? payload;
console.log(JSON.stringify(result, null, 2));

if (result && result.details) {
  const bad = result.details.filter((d) => d.status !== 'placed');
  if (bad.length) {
    console.log(`\n未放置成功的 ${bad.length} 个:`);
    for (const b of bad) console.log(`  - ${b.ref} (${b.device ?? ''}): ${b.status}${b.message ? ' / ' + b.message : ''}`);
    console.log('\n处理建议: 库中搜不到时，手动从立创库放置该器件，或调整蓝图里的 device 关键词。');
    process.exit(1);
  }
  console.log(`\n全部 ${result.placed} 个元件已放置。下一步: 按蓝图 nets 连线，或运行 --export-netlist 导出接线表。`);
}
