# 嘉立创EDA(EasyEDA) 专业版接入说明

`place-mcu-core.js` 把蓝图里的元件批量摆到原理图页面。原理是通过 **WebSocket 桥接**在运行中的 EDA 客户端里执行 JavaScript。

## 一、准备（第一次要配）

### 1. 装桥接扩展

嘉立创EDA 专业版 → 设置 → 扩展 → 扩展广场，搜索安装 **run-api-gateway**。
或直接下载：https://ext.lceda.cn/item/oshwhub/run-api-gateway

装完重载 EDA，扩展会自动尝试连接本机桥接服务（端口 49620–49629）。

### 2. 起桥接服务

桥接服务来自 `easyeda-api` 技能，路径一般在本机技能目录里：

```bash
# 目录示例（按你机器实际路径改）
cd ~/.workbuddy/skills/easyeda-api__skillhub
node scripts/bridge-server.mjs
```

首次需要 `npm install`（只有 `ws` 一个依赖）。

**必须后台常驻**，不要占着当前终端。

### 3. 验证

```bash
curl http://127.0.0.1:49620/health
# => {"service":"easyeda-bridge","edaConnected":true,...}
```

`edaConnected` 为 `true` 才算通。

## 二、执行放置

```bash
# 先看生成什么
node scripts/easyeda/place-mcu-core.js --blueprint assets/mcu-core.blueprint.json --print

# 确认无误再执行
node scripts/easyeda/place-mcu-core.js --blueprint assets/mcu-core.blueprint.json --execute
```

**前置条件：EDA 里必须有一个打开的原理图页面。** 脚本会检查当前文档类型，不是原理图会直接拒绝执行。

## 三、输出长什么样

```json
{
  "ok": true,
  "total": 18,
  "placed": 18,
  "details": [
    { "ref": "U1", "id": "gge123", "status": "placed" },
    { "ref": "C3", "id": "gge124", "status": "placed" }
  ]
}
```

`status` 三种：

| status | 含义 | 处理 |
|---|---|---|
| `placed` | 成功 | — |
| `not-found` | 库里搜不到该关键词 | 改蓝图里的 `device` 字段，或手动放置 |
| `error` | API 报错 | 看 `message`，多半是 BOM/PCB 参数或权限问题 |

## 四、坐标系统（最容易踩的坑）

| 域 | 单位 | 换算 |
|---|---|---|
| **原理图** | 0.01 英寸（10mil） | 1mm ≈ 3.937 单位 |
| **PCB** | 1mil | 1mm ≈ 39.37 单位 |

蓝图里的 `x`/`y` 是**原理图坐标**。把 500 当成 500mil 会偏 10 倍。

参考：一个 A4 原理图页约 1169 × 826 单位。蓝图布局大致落在 (300,180)–(760,560) 区间。

## 五、元件匹配策略

脚本对每个元件调用库检索：

```js
const hits = await eda.lib_Device.search(c.device, undefined, undefined, undefined, 20, 1);
```

取第一条结果。所以 `device` 字段要写成**能搜到唯一结果的关键词**：

| 蓝图字段 | 检索效果 |
|---|---|
| `STM32F103C8T6` | 精确型号，最佳 |
| `CAP` | 会命中一堆电容，取第一条，封装可能不符 |
| `RES` | 同上 |
| `Crystal` | 取第一条晶振 |

**建议**：首次跑完逐个核对外观，把命中的器件 `uuid` 回填到蓝图的新字段 `libraryUuid`/`uuid`（脚本后续支持直连 UUID，避免二次检索歧义）。

## 六、没实现的部分（别误以为有）

| 能力 | 状态 |
|---|---|
| 批量放置元件 | ✅ 已实现 |
| 导出接线清单 CSV | ✅ 已实现 |
| **自动连线** | ❌ 未实现（`SCH_PrimitiveWire.create` 是 BETA，多段线连错会整段失败） |
| **自动打网络标签** | ❌ 当前 API 未暴露网络标签图元类 |
| **自动 PCB 布局/布线** | ❌ 不建议全自动，去耦和晶振位置必须人看 |

连线阶段：用 `--export-netlist` 导出表，在 EDA 里照表连，或用 EDA 的「网络标签」手动打。
如果你要扩展自动连线，`SCH_PrimitiveWire.create(line, net, color, lineWidth, lineType)` 的 `line` 是
`[x1,y1,x2,y2,...]` 的多段坐标串，且**所有段必须彼此连接**，否则整个调用失败——建议一段一段调。

## 七、常见故障

| 现象 | 原因 | 处理 |
|---|---|---|
| `未发现 EDA 桥接服务` | 桥接没起 | 起 `bridge-server.mjs` |
| `桥接在，但 EDA 客户端未连接` | 扩展没加载/没重载 | 重载 EDA，确认扩展启用 |
| `当前活动文档不是原理图` | 停在 PCB 或起始页 | 切到原理图标签页 |
| 元件全 `not-found` | 检索词在你的库里没有 | 换成库里实际有的型号名 |
| 执行超时（30s+） | 元件太多一次执行太久 | 分批跑，或改蓝图 `options` 只放一部分 |
| 放出来位置挤在一起 | 坐标没按单位换算 | 检查 `x`/`y` 是否误用了 mm |
