/**
 * pcb-route.mjs — 按"电源先过电容再进 MCU"的原则布关键走线
 *
 * 走线坐标来自实测焊盘位置（单位 mil）。只布 Top 层，GND 靠铺铜。
 * 用法: node tools/pcb-route.mjs
 */

const exec = async (code) => {
  const r = await fetch('http://localhost:49620/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return r.json();
};

/* 焊盘坐标（实测，2026-12-08） */
const P = {
  'U3.VBAT': [1545.3, -1130.6],
  'U3.VDDA': [1702.8, -1130.6],
  'U3.VDD1': [1820.9, -855.0],
  'U3.VDD2': [1545.3, -795.9],
  'U3.VDD3': [1486.2, -1071.5],
  'U3.VSSA': [1683.1, -1130.6],
  'U3.NRST': [1663.4, -1130.6],
  'U3.OSCIN': [1624.0, -1130.6],
  'U3.OSCOUT': [1643.7, -1130.6],
  'U3.BOOT0': [1486.2, -992.8],
  'U3.BOOT1': [1820.9, -933.7],
  'U3.SWDIO': [1584.7, -795.9],
  'U3.SWCLK': [1486.2, -855.0],
  'C8.V33': [1871.2, -855.2],
  'C9.V33': [1545.6, -745.6],
  'C10.V33': [1435.9, -1071.2],
  'C11.V33': [1718.6, -1158.9],
  'R8.V33': [1663.6, -1217.6],
  'R8.NRST': [1663.6, -1138.9],
  'C5.NRST': [1731.6, -1138.9],
  'SW1.NRST': [1539.6, -1373.2],
  'C15.OSCIN': [1571.1, -1317.2],
  'X1.OSCIN': [1610.3, -1317.7],
  'C16.OSCOUT': [1736.0, -1248.2],
  'X1.OSCOUT': [1696.9, -1248.8],
  'R10.BOOT0': [1423.6, -1123.9],
  'H2.BOOT0': [1403.6, -992.2],
  'R9.BOOT1': [1871.2, -933.7],
  'H3.SWDIO': [1603.6, -583.2],
  'H3.SWCLK': [1503.6, -583.2],
};

/* 走线：path 为折线点列，width 单位 mil */
const ROUTES = [
  // ① 去耦电容 → 对应 VDD 引脚（直连，长度 ~50mil）
  { net: '3V3', width: 16, path: [P['U3.VDD1'], P['C8.V33']] },
  { net: '3V3', width: 16, path: [P['U3.VDD2'], P['C9.V33']] },
  { net: '3V3', width: 16, path: [P['U3.VDD3'], P['C10.V33']] },
  { net: '3V3', width: 16, path: [P['U3.VDDA'], [1702.8, -1158.9], P['C11.V33']] },
  // ② VBAT 并入 VDDA 那条（同一 3V3 支路）
  { net: '3V3', width: 16, path: [P['U3.VBAT'], [1545.3, -1158.9], [1702.8, -1158.9]] },

  // ③ NRST：MCU → R8 → C5 → 按钮
  { net: '$1N2179', width: 10, path: [P['U3.NRST'], P['R8.NRST']] },
  { net: '$1N2179', width: 10, path: [P['R8.NRST'], P['C5.NRST']] },
  { net: '$1N2179', width: 10, path: [P['C5.NRST'], [1731.6, -1500], [1539.6, -1500], P['SW1.NRST']] },

  // ④ 晶振
  { net: '$1N2177', width: 10, path: [P['U3.OSCIN'], [1624.0, -1317.2], P['X1.OSCIN']] },
  { net: '$1N2177', width: 10, path: [P['X1.OSCIN'], P['C15.OSCIN']] },
  { net: '$1N2178', width: 10, path: [P['U3.OSCOUT'], [1643.7, -1248.8], P['X1.OSCOUT']] },
  { net: '$1N2178', width: 10, path: [P['X1.OSCOUT'], P['C16.OSCOUT']] },

  // ⑤ BOOT0 / BOOT1
  { net: '$1N2193', width: 10, path: [P['U3.BOOT0'], [1486.2, -992.2], P['H2.BOOT0']] },
  { net: '$1N2193', width: 10, path: [P['H2.BOOT0'], [1423.6, -992.2], P['R10.BOOT0']] },
  { net: '$1N2182', width: 10, path: [P['U3.BOOT1'], P['R9.BOOT1']] },

  // ⑥ SWD
  { net: 'SWDIO', width: 10, path: [P['U3.SWDIO'], [1584.7, -583.2], P['H3.SWDIO']] },
  { net: 'SWCLK', width: 10, path: [P['U3.SWCLK'], [1503.6, -855.0], P['H3.SWCLK']] },
];

const code = `
const R = ${JSON.stringify(ROUTES)};
let ok = 0;
const errs = [];
for (const r of R) {
  for (let i = 0; i + 1 < r.path.length; i++) {
    const a = r.path[i], b = r.path[i + 1];
    try {
      const t = await eda.pcb_PrimitiveLine.create(r.net, 1, a[0], a[1], b[0], b[1], r.width);
      if (t) ok++; else errs.push({ net: r.net, seg: [a, b], err: 'null' });
    } catch (e) { errs.push({ net: r.net, seg: [a, b], err: String(e).slice(0, 80) }); }
  }
}
await eda.pcb_Document.save();
const tracks = await eda.pcb_PrimitiveLine.getAll();
return JSON.stringify({ ok, errs, total: tracks.length });
`;

const r = await exec(code);
if (!r.success) { console.error('布线失败:', JSON.stringify(r).slice(0, 500)); process.exit(1); }
const res = JSON.parse(r.result);
console.log(`· 走线段 ${res.ok} 条，PCB 总线数 ${res.total}`);
if (res.errs && res.errs.length) {
  console.log(`⚠ 失败 ${res.errs.length} 段:`);
  for (const e of res.errs.slice(0, 8)) console.log('  ', JSON.stringify(e));
}
