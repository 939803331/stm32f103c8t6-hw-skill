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
  C8: [280, 108, 180],    // VDD_1 右侧，间距 58mil（≥4mil 安全距）
  C9: [-108, 280, 270],   // VDD_2 上侧
  C10: [-280, -108, 0],   // VDD_3 左侧
  C11: [49, -280, 90],    // VDDA 下侧
  X1: [0, -440, 0],       // 晶振
  C15: [-120, -470, 180], // OSC_IN 匹配电容
  C16: [140, -440, 0],    // OSC_OUT 匹配电容
  R8: [-150, -340, 90],   // NRST 上拉
  C5: [120, -340, 90],    // NRST 对地电容
  R9: [290, 29.5, 180],   // BOOT1 下拉（右移避开 U3 脚）
  R10: [-200, -230, 90],  // BOOT0 下拉
  H2: [-300, -29, 180],   // BOOT0 跳线，靠左边
  SW1: [-300, -400, 0],   // 复位按钮，靠左下边
  H3: [-100, 380, 180],   // SWD 排针，靠上边
};

const BOARD_HALF = 500; // 1000 x 1000 mil ≈ 25.4 x 25.4 mm（方块）

const layoutCode = `
const comps = await eda.pcb_PrimitiveComponent.getAll();
const u3 = comps.find(c => c.getState_Designator() === 'U3');
const ox = u3.getState_X(), oy = u3.getState_Y();
const L = ${JSON.stringify(LAYOUT)};
const moved = [];
for (const c of comps) {
  const d = c.getState_Designator();
  const t = L[d];
  if (!t) continue;
  await eda.pcb_PrimitiveComponent.modify(c.getState_PrimitiveId(), { x: ox + t[0], y: oy + t[1], rotation: t[2] });
  moved.push(d);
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
