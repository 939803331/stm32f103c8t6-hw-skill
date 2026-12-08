/**
 * pcb-layout.mjs — 把 PCB 器件按"方块 + 靠边 + 电容贴引脚"布局，并画方形板框
 *
 * 坐标单位 mil（1mm = 39.37）。布局以 U3 中心为原点，整体平移到实际位置。
 *
 * 用法: node tools/pcb-layout.mjs
 */

const exec = async (code) => {
  const r = await fetch('http://localhost:49620/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return r.json();
};

/* 相对 U3 中心的布局（mil） */
const LAYOUT = {
  U3: [0, 0, 0],
  C8: [340, 160, 180],    // VDD_1 右，与 R9 对齐 x=340；上下拉开到 190mil
  C9: [-108, 285, 270],   // VDD_2 上
  C10: [-285, -108, 0],   // VDD_3 左
  C11: [49, -285, 90],    // VDDA 下
  X1: [0, -480, 0],       // 晶振（拉开）
  C15: [-160, -520, 180], // OSC_IN 匹配
  C16: [180, -480, 0],    // OSC_OUT 匹配
  R8: [-180, -380, 90],   // NRST 上拉
  C5: [160, -380, 90],    // NRST 电容
  R9: [340, -30, 180],    // BOOT1 下拉，与 C8 对齐 x=340；上下拉开到 190mil
  R10: [-240, -260, 90],  // BOOT0 下拉
  H2: [-360, -29, 180],   // BOOT0 跳线，左边沿
  SW1: [-360, -460, 0],   // 按钮，左下边沿
  H3: [-120, 460, 180],   // SWD 排针，上边沿
};

const BOARD_HALF = 600; // 1200 x 1200 mil ≈ 30.5 x 30.5 mm（方块）

const layoutCode = `
const comps = await eda.pcb_PrimitiveComponent.getAll();
const u3 = comps.find(c => c.getState_Designator() === 'U3' || c.getState_Designator() === 'STM32F103C8T6');
const ox = u3.getState_X(), oy = u3.getState_Y();
const L = ${JSON.stringify(LAYOUT)};
// 位号已被改成显示名称，改用"当前中心相对 U3 的偏移"识别元件；
// C8/R9 位置需要反复调整，改按焊盘网络识别，避免识别键过期
const RX = { '0,0':'U3', '-108,285':'C9', '-285,-108':'C10', '49,-285':'C11',
  '0,-480':'X1', '-160,-520':'C15', '180,-480':'C16', '-180,-380':'R8', '160,-380':'C5',
  '-240,-260':'R10', '-360,-29':'H2', '-360,-460':'SW1', '-120,460':'H3' };
const moved = [];
for (const c of comps) {
  const rx = Math.round(c.getState_X() - ox), ry = Math.round(c.getState_Y() - oy);
  const key = String(rx) + ',' + String(ry);
  let ref = RX[key];
  if (!ref) {
    const ps = await eda.pcb_PrimitiveComponent.getAllPinsByPrimitiveId(c.getState_PrimitiveId());
    const ns = (ps || []).map(p => p.getState_Net());
    if (ns.includes('$1N2182') && ns.includes('GND')) ref = 'R9';
    else if (ns.includes('3V3') && ns.includes('GND') && rx > 250 && ry > -100 && ry < 300) ref = 'C8';
  }
  const t = ref ? L[ref] : null;
  if (!t) continue;
  await eda.pcb_PrimitiveComponent.modify(c.getState_PrimitiveId(), { x: ox + t[0], y: oy + t[1], rotation: t[2] });
  moved.push(ref);
}
await new Promise(r => setTimeout(r, 800));
return JSON.stringify({ ox, oy, moved, count: moved.length });
`;

const r1 = await exec(layoutCode);
if (!r1.success) { console.error('布局失败:', JSON.stringify(r1).slice(0, 400)); process.exit(1); }
const info = JSON.parse(r1.result);
console.log(`· 器件已就位 ${info.count}/15，U3 原点 (${info.ox.toFixed(1)}, ${info.oy.toFixed(1)})`);

/* 画方形板框（四条线，BoardOutline 层，线宽 10mil） */
const frameCode = `
const ox = ${info.ox}, oy = ${info.oy}, H = ${BOARD_HALF};
const pts = [[ox - H, oy - H], [ox + H, oy - H], [ox + H, oy + H], [ox - H, oy + H]];
const created = [];
for (let i = 0; i < 4; i++) {
  const a = pts[i], b = pts[(i + 1) % 4];
  try {
    const l = await eda.pcb_PrimitiveLine.create('', 'BoardOutline', a[0], a[1], b[0], b[1], 10);
    created.push(!!l);
  } catch (e) { created.push(String(e)); }
}
await eda.pcb_Document.save();
return JSON.stringify({ created });
`;

const r2 = await exec(frameCode);
if (!r2.success) { console.error('板框失败:', JSON.stringify(r2).slice(0, 600)); process.exit(1); }
console.log('· 板框:', r2.result);
console.log(`  板尺寸 ${(BOARD_HALF * 2 / 39.37).toFixed(1)} × ${(BOARD_HALF * 2 / 39.37).toFixed(1)} mm`);
