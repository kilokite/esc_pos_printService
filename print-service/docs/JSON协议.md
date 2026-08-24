# 打印 JSON 协议

HTTP `POST /print` 的 Body，以及 WebSocket `{ "type": "print", "payload": ... }` 的 `payload`，使用同一份结构。

指令按数组顺序执行。未知 `op`、类型不对或越界会 **整单拒绝**，不会打出半张错票。

示例：`examples/receipt.json`、`examples/capability.json`。

## 顶层

```json
{
  "id": "demo-001",
  "copies": 1,
  "options": {
    "encoding": "GB18030",
    "width": 48,
    "lineSpace": 28
  },
  "commands": []
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | 否 | 任务 id。HTTP 响应和 WS ack 会带回。省略则服务生成 UUID |
| `copies` | integer | 否 | 份数，1–20，默认 1。每份都会完整执行全部指令 |
| `options` | object | 否 | 本单覆盖服务配置 |
| `options.encoding` | string | 否 | 如 `GB18030`。默认用配置 `printer.encoding` |
| `options.width` | integer | 否 | 半角列数，8–64。影响 `drawLine`、`table`、`wrap` |
| `options.lineSpace` | integer | 否 | 默认行距（dot），0–255。未写时服务用 28 |
| `commands` | array | 是 | 非空。每项是一条带 `op` 的指令 |

## 公共约定

### 对齐 `align`

`lt` 左、`ct` 中、`rt` 右。

`tableCustom` 的列对齐额外接受 `left` / `center` / `right`。

### 字体 `font`

`a` / `b` / `c`，对应 ESC/POS Font A/B/C。

### 样式 `style`

`normal`、`b`、`i`、`u`、`u2`、`bi`、`bu`、`bu2`、`biu`、`biu2`、`iu`、`iu2`。

含义：`b` 加粗，`i` 斜体，`u` 下划线，`u2` 双点下划线，可组合。

### 字号 `size`

整数 `0`–`7`（宽高相同），或 `[宽, 高]`，每维 `0`–`7`。`0` 为默认大小。

### 文本内联样式

下列指令可直接带样式，不必先单独发 `align` / `font` / `style` / `size`：

`text`、`pureText`、`wrap`、`field`

| 字段 | 类型 | 说明 |
|---|---|---|
| `align` | 见上 | 本行对齐 |
| `font` | 见上 | 本行字体 |
| `style` | 见上 | 本行样式 |
| `size` | 见上 | 本行字号 |
| `lineSpace` | integer \| null | 本行行距；`null` 恢复打印机默认 |

状态类指令（`font`、`style`、`size`、`align`、`lineSpace`）会改后续文本，直到再次修改。

### 光栅模式 `rasterMode` / `qrMode`

`normal`、`dw`、`dh`、`dwdh`（倍宽 / 倍高 / 双倍）。

---

## 指令

### `init`

硬件初始化，并恢复本单默认行距。服务在每份副本开头也会先做一次。

```json
{ "op": "init" }
```

### `text`

打印一行文本（自动换行符，按 `encoding` 编码）。

```json
{ "op": "text", "text": "大 吉", "align": "ct", "style": "b", "size": [2, 2], "lineSpace": 80 }
```

| 字段 | 必填 |
|---|---|
| `text` | 是 |
| 内联样式 | 否 |

### `pureText`

不按当前编码表处理的纯文本（对应库的 `pureText`）。字段同 `text`。

### `feed`

走纸空行。`n` 为 1–50，默认 1。

```json
{ "op": "feed", "n": 2 }
```

### `newLine`

只打一个换行。

```json
{ "op": "newLine" }
```

### `font` / `style` / `align`

```json
{ "op": "font", "value": "a" }
{ "op": "style", "value": "b" }
{ "op": "align", "value": "ct" }
```

### `size`

两种写法：

```json
{ "op": "size", "value": [1, 1] }
{ "op": "size", "width": 1, "height": 0 }
```

`value` 与 `width`+`height` 二选一。

### `lineSpace` / `spacing`

行距、字距，单位 dot，0–255。`value` 为 `null` 或不写则恢复打印机默认。

```json
{ "op": "lineSpace", "value": 28 }
{ "op": "spacing", "value": 0 }
```

### `encode`

切换后续文本编码。

```json
{ "op": "encode", "value": "GB18030" }
```

### `reverse`

反白。`on` 必填。

```json
{ "op": "reverse", "on": true }
```

### `color`

双色机：`0` 主色（黑），`1` 次色（红）。

```json
{ "op": "color", "value": 0 }
```

### `margin`

边距，各字段 0–255，可只写需要的。

```json
{ "op": "margin", "left": 0, "right": 0, "bottom": 0 }
```

### `hardware`

`action`：`init` / `select` / `reset`。

```json
{ "op": "hardware", "action": "init" }
```

### `control`

走纸控制符：`lf`、`glf`、`ff`、`cr`、`ht`、`vt`。

```json
{ "op": "control", "value": "lf" }
```

### `line`

分隔线。不写 `char` 或为 `-` 时走打印机 `drawLine`（按当前 `width` 打 `-`）。其他字符按纸宽重复打印。

```json
{ "op": "line" }
{ "op": "line", "char": "=" }
```

### `table`

等宽分栏（库按字符长度均分，中文可能对不齐，商品表更适合 `tableCustom` 或自己用空格排）。

```json
{ "op": "table", "cells": ["苹果", "x2", "¥12.00"] }
```

`cells` 必须是非空字符串数组。

### `tableCustom`

自定义列宽。`width` 为相对比例（如 0.5 + 0.2 + 0.3），也可用 `cols` 指定列字符数。

```json
{
  "op": "tableCustom",
  "size": [1, 1],
  "columns": [
    { "text": "苹果", "align": "lt", "width": 0.5, "style": "normal" },
    { "text": "x2", "align": "rt", "width": 0.2 },
    { "text": "¥12.00", "align": "rt", "width": 0.3 }
  ]
}
```

| 字段 | 说明 |
|---|---|
| `columns` | 必填，非空 |
| `columns[].text` | 必填 |
| `columns[].align` | `lt`/`ct`/`rt` 或 `left`/`center`/`right` |
| `columns[].width` | 相对宽度，0–1 一类小数 |
| `columns[].cols` | 列宽字符数，≥1 |
| `columns[].style` | 见样式 |
| `size` | `[宽, 高]` 整行字号 |

### `image`

本地路径或 `http`/`https` URL。URL 先下载到配置的临时目录，Floyd-Steinberg 抖动后 raster 打印，打完删除临时文件。

```json
{
  "op": "image",
  "src": "https://example.com/logo.png",
  "dither": true,
  "threshold": 128,
  "maxWidth": 384,
  "align": "ct"
}
```

| 字段 | 默认 | 说明 |
|---|---|---|
| `src` | 必填 | URL 或本地路径（相对路径相对进程工作目录） |
| `dither` | `true` | `false` 为硬阈值二值化 |
| `threshold` | `128` | 0–255 |
| `maxWidth` | 配置 `paperDots` | 缩放上限（点） |
| `maxHeight` | 不限制 | ≥1 |
| `aspectFix` | `1` | 高度缩放系数 |
| `align` | 当前对齐 | |
| `rasterMode` | `normal` | 见光栅模式 |

只接受 `http:` / `https:` 远程地址。下载超时与大小见服务配置。

### `qr`

默认用 raster 图（兼容性好，对应库的 `qrimage`）。`mode: "native"` 走打印机二维码指令，部分机型不支持。

```json
{ "op": "qr", "data": "https://example.com/order/1", "mode": "raster", "align": "ct" }
{ "op": "qr", "data": "native-demo", "mode": "native", "version": 5, "level": "m", "size": 6 }
```

| 字段 | 默认 | 说明 |
|---|---|---|
| `data` | 必填 | 内容 |
| `mode` | `raster` | `raster` / `native` |
| `align` | 当前对齐 | |
| `version` | native 时 5 | 1–40 |
| `level` | native 时 `m` | `l` / `m` / `q` / `h` |
| `size` | native 时 6 | 1–16 |
| `type` | raster 时 `png` | 交给 qr-image |
| `qrMode` | raster 时 `normal` | 光栅模式 |

### `barcode`

一维码。`type` 原样传给 escpos，常见：`UPC_A`、`UPC_E`、`EAN13`、`EAN8`、`CODE39`、`ITF`、`NW7`、`CODE93`、`CODE128`。

库对数据长度有要求，例如 EAN13 要 12 位、EAN8 要 7 位、ITF 要偶数位，不符会在打印时报错。

```json
{
  "op": "barcode",
  "data": "CODE128",
  "type": "CODE128",
  "width": 2,
  "height": 80,
  "position": "blw",
  "font": "a",
  "align": "ct"
}
```

| 字段 | 范围 / 取值 |
|---|---|
| `data` / `type` | 必填 |
| `width` | 1–5 |
| `height` | 1–255 |
| `position` | `off` 不印文字 / `abv` 上方 / `blw` 下方 / `bth` 两侧 |
| `font` | `a` / `b` / `c` |
| `includeParity` | 布尔。EAN 校验位，默认由库处理 |
| `align` | `lt` / `ct` / `rt` |

### `pdf417`

打印机原生 PDF417（`GS ( k`）。低端机可能打不出来。

```json
{
  "op": "pdf417",
  "data": "堆叠条码内容",
  "columns": 0,
  "rows": 0,
  "width": 1,
  "height": 1,
  "ecLevel": 1,
  "truncated": false,
  "align": "ct"
}
```

| 字段 | 范围 |
|---|---|
| `data` | 必填 |
| `columns` | 0–30，0 为自动 |
| `rows` | 0–90，0 为自动 |
| `width` | 1–8 模块宽 |
| `height` | 1–8 行高倍率 |
| `ecLevel` | 0–8 |
| `truncated` | 截断模式 |

### `cut`

切刀在打印头前方，必须先走出这段距离再切，否则会切到内容。服务会先按配置 `printer.cutFeedDots` 用 `ESC J` 走固定点数（不受字号影响），再执行切刀。`feed` 只是额外按行走纸，一般不用写。

```json
{ "op": "cut", "partial": true }
```

| 字段 | 默认 | 说明 |
|---|---|---|
| `partial` | `true` | `true` 半切，`false` 全切 |
| `feed` | `0` | 补偿之外再走的行数，0–20。切刀距离请改配置 `cutFeedDots`，不要靠这个 |

### `beep`

`n`、`t` 均 1–9。`t` 的单位是 100ms。

```json
{ "op": "beep", "n": 2, "t": 2 }
```

### `cashdraw`

弹钱箱。`pin` 为 2–5，默认 2。

```json
{ "op": "cashdraw", "pin": 2 }
```

### `raw`

直接写 ESC/POS 字节，`hex` 与 `base64` 至少提供一个。

hex 可带空格或冒号：`1d 56 00`、`1d:56:00`。

```json
{ "op": "raw", "hex": "1d 56 00" }
{ "op": "raw", "base64": "HVYA" }
```

### `wrap`

按 `options.width`（或配置纸宽）做 **CJK 显示宽度** 自动换行后逐行 `text`。中文/全角算 2，半角算 1。

```json
{ "op": "wrap", "text": "较长的解签正文……", "indent": "  ", "align": "lt" }
```

| 字段 | 说明 |
|---|---|
| `text` | 必填 |
| `indent` | 每行前缀，默认空 |
| 内联样式 | 可选 |

### `field`

标签与内容同一行，标签按显示宽度垫到 `labelCols`。

```json
{ "op": "field", "label": " 宜", "value": "早睡  微笑", "labelCols": 8 }
```

| 字段 | 默认 |
|---|---|
| `label` / `value` | 必填 |
| `labelCols` | 8（1–48） |
| 内联样式 | 可选 |

---

## 完整小票示例

```json
{
  "id": "order-10001",
  "copies": 1,
  "options": { "encoding": "GB18030", "width": 48, "lineSpace": 28 },
  "commands": [
    { "op": "text", "text": "示例店", "align": "ct", "style": "b", "size": [1, 1] },
    { "op": "line" },
    {
      "op": "tableCustom",
      "columns": [
        { "text": "商品", "align": "lt", "width": 0.5 },
        { "text": "数量", "align": "rt", "width": 0.2 },
        { "text": "金额", "align": "rt", "width": 0.3 }
      ]
    },
    { "op": "text", "text": "合计 ¥17.00", "align": "rt", "style": "b", "size": [0, 0] },
    { "op": "qr", "data": "https://example.com/order/10001", "align": "ct" },
    { "op": "cut", "partial": true }
  ]
}
```

带图时把 `src` 换成可访问的 URL 或本机路径即可：

```json
{ "op": "image", "src": "https://example.com/logo.png", "dither": true, "align": "ct" }
```

## 与代码打印的对应关系

JSON 命令流对应 `escpos.Printer` 的方法；用代码能排出来的版式（对齐、字体、字号、行距、图、码、表格、切刀），用上述 `op` 也能写出来。`wrap` / `field` 是中文排版辅助，对应旧项目 `fortune.js` 的换行与标签对齐，不是 ESC/POS 原生命令。
