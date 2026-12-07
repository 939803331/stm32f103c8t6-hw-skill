#!/usr/bin/env node
/**
 * extract-sch.mjs — 从运行中的嘉立创EDA专业版导出当前原理图页的完整图元数据
 *
 * 依赖 EasyEDA 桥接（run-api-gateway 扩展 + bridge-server），默认端口 49620。
 *
 * 用法:
 *   node tools/extract-sch.mjs --out assets/reference-designs/rx-usb/source-raw.json
 *   node tools/extract-sch.mjs --page 0c33f7a8a7f9fcc3 --out xxx.json
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
function arg(name, def) {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
}

const PORT = Number(arg('port', process.env.EDA_BRIDGE_PORT || 49620));
const PAGE = arg('page', '');
const OUT = resolve(arg('out', 'assets/reference-designs/rx-usb/source-raw.json'));

/** 在 EDA 沙箱里执行的抓取代码（字符串形式） */
const EXTRACT_CODE = `
const g = (o, m) => (typeof o[m] === 'function' ? o[m]() : null);
const pageInfo = await eda.dmt_Schematic.getCurrentSchematicPageInfo();
const schInfo = await eda.dmt_Schematic.getCurrentSchematicInfo();
const proj = await eda.dmt_Project.getCurrentProjectInfo();

const comps = [];
const pins = [];
for (const c of await eda.sch_PrimitiveComponent.getAll()) {
  const item = {
    id: g(c, 'getState_PrimitiveId'),
    primitiveType: g(c, 'getState_PrimitiveType'),
    componentType: g(c, 'getState_ComponentType'),
    designator: g(c, 'getState_Designator'),
    name: g(c, 'getState_Name'),
    x: g(c, 'getState_X'),
    y: g(c, 'getState_Y'),
    rotation: g(c, 'getState_Rotation'),
    mirror: g(c, 'getState_Mirror'),
    component: g(c, 'getState_Component'),
    symbol: g(c, 'getState_Symbol'),
    footprint: g(c, 'getState_Footprint'),
    manufacturer: g(c, 'getState_Manufacturer'),
    manufacturerId: g(c, 'getState_ManufacturerId'),
    supplier: g(c, 'getState_Supplier'),
    supplierId: g(c, 'getState_SupplierId'),
    net: g(c, 'getState_Net'),
    otherProperty: g(c, 'getState_OtherProperty'),
    addIntoBom: g(c, 'getState_AddIntoBom'),
    addIntoPcb: g(c, 'getState_AddIntoPcb'),
    subPartName: g(c, 'getState_SubPartName'),
    uniqueId: g(c, 'getState_UniqueId'),
  };
  comps.push(item);
  if (item.componentType === 'part' || item.componentType === 'netflag') {
    let list = [];
    try { list = (await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(item.id)) || []; } catch (e) { list = []; }
    for (const p of list) {
      pins.push({
        owner: item.id,
        designator: item.designator,
        number: g(p, 'getState_PinNumber'),
        name: g(p, 'getState_PinName'),
        x: g(p, 'getState_X'),
        y: g(p, 'getState_Y'),
        rotation: g(p, 'getState_Rotation'),
        length: g(p, 'getState_PinLength'),
      });
    }
  }
}

const wires = (await eda.sch_PrimitiveWire.getAll()).map(w => ({
  id: g(w, 'getState_PrimitiveId'),
  line: g(w, 'getState_Line'),
  net: g(w, 'getState_Net'),
  color: g(w, 'getState_Color'),
  lineWidth: g(w, 'getState_LineWidth'),
  lineType: g(w, 'getState_LineType'),
}));

const texts = (await eda.sch_PrimitiveText.getAll()).map(t => ({
  id: g(t, 'getState_PrimitiveId'),
  x: g(t, 'getState_X'),
  y: g(t, 'getState_Y'),
  content: g(t, 'getState_Content'),
  rotation: g(t, 'getState_Rotation'),
  color: g(t, 'getState_TextColor'),
  fontName: g(t, 'getState_FontName'),
  fontSize: g(t, 'getState_FontSize'),
  bold: g(t, 'getState_Bold'),
  italic: g(t, 'getState_Italic'),
  underLine: g(t, 'getState_UnderLine'),
  alignMode: g(t, 'getState_AlignMode'),
}));

const attrs = (await eda.sch_PrimitiveAttribute.getAll()).map(a => ({
  id: g(a, 'getState_PrimitiveId'),
  parentId: g(a, 'getState_ParentPrimitiveId'),
  key: g(a, 'getState_Key'),
  value: g(a, 'getState_Value'),
  x: g(a, 'getState_X'),
  y: g(a, 'getState_Y'),
  rotation: g(a, 'getState_Rotation'),
  keyVisible: g(a, 'getState_KeyVisible'),
  valueVisible: g(a, 'getState_ValueVisible'),
  fontName: g(a, 'getState_FontName'),
  fontSize: g(a, 'getState_FontSize'),
  alignMode: g(a, 'getState_AlignMode'),
  color: g(a, 'getState_Color'),
}));

const arcs = (await eda.sch_PrimitiveArc.getAll()).map(o => ({
  id: g(o, 'getState_PrimitiveId'),
  startX: g(o, 'getState_StartX'), startY: g(o, 'getState_StartY'),
  endX: g(o, 'getState_EndX'), endY: g(o, 'getState_EndY'),
  referenceX: g(o, 'getState_ReferenceX'), referenceY: g(o, 'getState_ReferenceY'),
  color: g(o, 'getState_Color'), lineWidth: g(o, 'getState_LineWidth'), lineType: g(o, 'getState_LineType'),
}));

const rects = (await eda.sch_PrimitiveRectangle.getAll()).map(o => ({
  id: g(o, 'getState_PrimitiveId'),
  x: g(o, 'getState_TopLeftX'), y: g(o, 'getState_TopLeftY'),
  width: g(o, 'getState_Width'), height: g(o, 'getState_Height'),
  rotation: g(o, 'getState_Rotation'),
  color: g(o, 'getState_Color'), fillColor: g(o, 'getState_FillColor'),
  lineWidth: g(o, 'getState_LineWidth'), fillStyle: g(o, 'getState_FillStyle'),
}));

const polygons = (await eda.sch_PrimitivePolygon.getAll()).map(o => ({
  id: g(o, 'getState_PrimitiveId'),
  line: g(o, 'getState_Line'),
  color: g(o, 'getState_Color'), fillColor: g(o, 'getState_FillColor'),
  lineWidth: g(o, 'getState_LineWidth'),
}));

const circles = (await eda.sch_PrimitiveCircle.getAll()).map(o => ({
  id: g(o, 'getState_PrimitiveId'),
  centerX: g(o, 'getState_CenterX'), centerY: g(o, 'getState_CenterY'), radius: g(o, 'getState_Radius'),
  color: g(o, 'getState_Color'), fillColor: g(o, 'getState_FillColor'),
  lineWidth: g(o, 'getState_LineWidth'), fillStyle: g(o, 'getState_FillStyle'),
}));

const buses = (await eda.sch_PrimitiveBus.getAll()).map(o => ({
  id: g(o, 'getState_PrimitiveId'),
  line: g(o, 'getState_Line'), busName: g(o, 'getState_BusName'),
  color: g(o, 'getState_Color'), lineWidth: g(o, 'getState_LineWidth'),
}));

// 权威网表：EDA 自己的 pinInfoMap（几何推断会漏跨页/标签连接）
let netlist = null;
try {
  const nl = JSON.parse(await eda.sch_Netlist.getNetlist());
  const comps2 = {};
  for (const [uid, comp] of Object.entries(nl.components || {})) {
    comps2[uid] = {
      designator: comp.props && comp.props.Designator ? comp.props.Designator : null,
      pins: comp.pinInfoMap
        ? Object.values(comp.pinInfoMap).map(p => ({ number: p.number, name: p.name, net: p.net }))
        : [],
    };
  }
  netlist = { components: comps2 };
} catch (e) {
  netlist = { error: String(e) };
}

return JSON.stringify({
  extractedAt: new Date().toISOString(),
  project: proj ? proj.friendlyName : null,
  schematic: schInfo ? { uuid: schInfo.uuid, name: schInfo.name } : null,
  page: pageInfo ? { uuid: pageInfo.uuid, name: pageInfo.name } : null,
  components: comps,
  pins,
  netlist,
  wires,
  texts,
  attributes: attrs,
  arcs, rects, polygons, circles, buses,
});
`;

async function health() {
  const r = await fetch(`http://localhost:${PORT}/health`);
  return r.json();
}

async function execute(code) {
  const r = await fetch(`http://localhost:${PORT}/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const j = await r.json();
  if (!j.success) throw new Error('EDA 执行失败: ' + JSON.stringify(j));
  return j.result;
}

const h = await health();
if (h.service !== 'easyeda-bridge' || !h.edaConnected) {
  console.error('× 桥接未就绪或 EDA 未连接:', JSON.stringify(h));
  process.exit(1);
}

if (PAGE) {
  await execute(`await eda.dmt_EditorControl.openDocument(${JSON.stringify(PAGE)}); await new Promise(r=>setTimeout(r,1200)); return 'ok';`);
}

const raw = await execute(EXTRACT_CODE);
const data = JSON.parse(raw);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(data, null, 2), 'utf8');

const byType = {};
for (const c of data.components) byType[c.componentType] = (byType[c.componentType] || 0) + 1;

console.log(`✔ 已导出 ${data.project} / ${data.schematic?.name} / ${data.page?.name}`);
console.log(`  元件 ${data.components.length}  导线 ${data.wires.length}  文本 ${data.texts.length}  属性 ${data.attributes.length}`);
console.log(`  其它图元: arc ${data.arcs.length} rect ${data.rects.length} polygon ${data.polygons.length} circle ${data.circles.length} bus ${data.buses.length}`);
console.log(`  元件类型分布: ${JSON.stringify(byType)}`);
console.log(`  → ${OUT}`);
