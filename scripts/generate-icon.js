/**
 * 生成丁香记账应用图标（256x256 PNG）
 *
 * 用纯 Node.js 内置模块生成，不依赖任何第三方图像库。
 * 图标设计：丁香绿色圆角方形 + 白色 ¥ 符号简笔
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 256;
const resourcesDir = path.join(__dirname, '..', 'resources');

// 确保目录存在
if (!fs.existsSync(resourcesDir)) {
  fs.mkdirSync(resourcesDir, { recursive: true });
}

// 构建原始像素数据（RGBA，每行前加 filter byte = 0）
const rawData = Buffer.alloc(SIZE * (1 + SIZE * 4));

for (let y = 0; y < SIZE; y++) {
  const rowOffset = y * (1 + SIZE * 4);
  rawData[rowOffset] = 0; // filter: none

  for (let x = 0; x < SIZE; x++) {
    const pxOffset = rowOffset + 1 + x * 4;
    const cx = x - SIZE / 2;
    const cy = y - SIZE / 2;
    const r = SIZE / 2 - 4;

    // 圆角方形判断
    const cornerR = 40;
    const inSquare = Math.abs(cx) < r && Math.abs(cy) < r;
    const inCorner = !(
      (cx > r - cornerR && cy > r - cornerR) ||
      (cx < -r + cornerR && cy > r - cornerR) ||
      (cx > r - cornerR && cy < -r + cornerR) ||
      (cx < -r + cornerR && cy < -r + cornerR)
    );
    const inRounded = inCorner || (
      Math.hypot(Math.max(Math.abs(cx) - (r - cornerR), 0), Math.max(Math.abs(cy) - (r - cornerR), 0)) < cornerR
    );

    if (inRounded) {
      if (inSquare) {
        // ¥ 符号笔画检测
        const drawY = isYenPixel(cx, cy, r);
        if (drawY) {
          // 白色 ¥ 符号
          rawData[pxOffset] = 255;     // R
          rawData[pxOffset + 1] = 255; // G
          rawData[pxOffset + 2] = 255; // B
          rawData[pxOffset + 3] = 255; // A
        } else {
          // 丁香绿背景
          rawData[pxOffset] = 79;      // R
          rawData[pxOffset + 1] = 111; // G
          rawData[pxOffset + 2] = 82;  // B
          rawData[pxOffset + 3] = 255; // A
        }
      } else {
        // 圆角外侧：透明
        rawData[pxOffset] = 0;
        rawData[pxOffset + 1] = 0;
        rawData[pxOffset + 2] = 0;
        rawData[pxOffset + 3] = 0;
      }
    } else {
      // 方形外侧：透明
      rawData[pxOffset] = 0;
      rawData[pxOffset + 1] = 0;
      rawData[pxOffset + 2] = 0;
      rawData[pxOffset + 3] = 0;
    }
  }
}

// 判断像素是否属于 ¥ 符号
function isYenPixel(cx, cy, r) {
  const scale = r / 128;
  const lx = cx / scale;
  const ly = cy / scale;
  const lineW = 8;

  // Y 的上半部分 (V shape) - 两条斜线
  const yTop = -30;
  const yMid = 10;
  const yBot = 45;

  // 左侧斜线：从 (0, yTop) 到 (-40, yMid)
  const leftSlash = Math.abs(lx - (ly - yTop) * (-40 - 0) / (yMid - yTop) - 0) < lineW * 0.8
    && ly >= yTop && ly <= yMid;

  // 右侧斜线：从 (0, yTop) 到 (40, yMid)
  const rightSlash = Math.abs(lx - (ly - yTop) * (40 - 0) / (yMid - yTop) - 0) < lineW * 0.8
    && ly >= yTop && ly <= yMid;

  // 竖线：从 top 到 mid (中间)
  const vertLine = Math.abs(lx) < lineW * 0.7 && ly >= yTop && ly <= yMid;

  // 底部横线1 (中间)
  const midBar = Math.abs(ly - yMid) < lineW && Math.abs(lx) < 48;

  // 底部竖线
  const botVert = Math.abs(lx) < lineW * 0.7 && ly >= yMid && ly <= yBot;

  // 底部横线2
  const botBar = Math.abs(ly - yBot) < lineW && Math.abs(lx) < 48;

  return leftSlash || rightSlash || vertLine || midBar || botVert || botBar;
}

// 压缩图像数据
const compressed = zlib.deflateSync(rawData);

// 构建 PNG 文件
function crc32(buf) {
  let crc = 0xFFFFFFFF;
  const table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c;
  }
  for (let i = 0; i < buf.length; i++) {
    crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeB = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeB, data]);
  const crcVal = Buffer.alloc(4);
  crcVal.writeUInt32BE(crc32(crcData));
  return Buffer.concat([len, typeB, data, crcVal]);
}

// PNG Signature
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// IHDR
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);   // width
ihdr.writeUInt32BE(SIZE, 4);   // height
ihdr[8] = 8;                    // bit depth
ihdr[9] = 6;                    // color type: RGBA
ihdr[10] = 0;                   // compression
ihdr[11] = 0;                   // filter
ihdr[12] = 0;                   // interlace

// 组装
const png = Buffer.concat([
  signature,
  chunk('IHDR', ihdr),
  chunk('IDAT', compressed),
  chunk('IEND', Buffer.alloc(0))
]);

fs.writeFileSync(path.join(resourcesDir, 'icon.png'), png);
fs.writeFileSync(path.join(resourcesDir, 'icon.ico'), png); // 简单复制，Windows 也能用
console.log(`Icon generated: ${SIZE}x${SIZE} PNG (${png.length} bytes)`);
console.log('Saved to resources/icon.png');
