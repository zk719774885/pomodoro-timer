const fs = require('fs');
const path = require('path');

// 图标尺寸：256x256 像素
const size = 256;
// 存储 RGBA 像素数据 (每个像素4个字节: R, G, B, A)
const canvas = [];

// 遍历画布的每个像素，计算颜色值
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    // 圆心坐标
    const cx = size / 2;  // 128
    const cy = size / 2;  // 128
    // 圆的半径（留出10像素边距）
    const r = size / 2 - 10;  // 118
    // 计算当前像素到圆心的距离
    const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);

    if (dist < r) {
      // === 在圆内部：生成绿色渐变 ===
      // 距离圆心越远，绿色越暗 (200 -> 150)
      const green = Math.floor(200 - (dist / r) * 50);
      // RGBA: 红色0, 绿色渐变, 蓝色0, 不透明255
      canvas.push(0, 150, green, 255);
    } else if (dist < r + 5) {
      // === 在圆边缘：白色描边 ===
      // 5像素宽的白色边缘
      canvas.push(255, 255, 255, 255);
    } else {
      // === 在圆外部：完全透明 ===
      canvas.push(0, 0, 0, 0);
    }
  }
}

/**
 * 创建 PNG 图像文件
 * @param {number} width - 图像宽度
 * @param height - 图像高度
 * @param rgbaData - RGBA 像素数据
 * @returns {Buffer} - PNG 文件数据
 */
function createPNG(width, height, rgbaData) {
  // PNG 文件签名（固定8字节）
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  /**
   * 计算 CRC32 校验和
   * PNG 使用 CRC32 来验证数据块的完整性
   */
  function crc32(data) {
    let crc = 0xffffffff;
    const table = [];
    // 预计算 CRC 查找表（256个值）
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        // 位运算计算 CRC
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[n] = c;
    }
    // 计算数据的 CRC
    for (let i = 0; i < data.length; i++) {
      crc = table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  /**
   * 创建 PNG 数据块
   * PNG 由多个数据块组成，每个块包含：长度(4字节) + 类型(4字节) + 数据 + CRC(4字节)
   */
  function createChunk(type, data) {
    // 1. 长度字段（4字节，大端序）
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    // 2. 类型字段（如 "IHDR", "IDAT", "IEND"）
    const typeBuffer = Buffer.from(type);
    // 3. 计算 CRC（类型 + 数据）
    const crcData = Buffer.concat([typeBuffer, data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(crcData));
    // 4. 拼接完整数据块
    return Buffer.concat([length, typeBuffer, data, crc]);
  }

  // === IHDR 数据块：图像头信息 ===
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);      // 图像宽度
  ihdr.writeUInt32BE(height, 4);     // 图像高度
  ihdr[8] = 8;                        // 位深度（8位）
  ihdr[9] = 6;                        // 颜色类型：6 = RGBA
  ihdr[10] = 0;                       // 压缩方法：0 = deflate
  ihdr[11] = 0;                       // 滤波方法：0 = 标准
  ihdr[12] = 0;                       // 交错方法：0 = 无交错

  // === 准备原始图像数据 ===
  const rawData = [];
  // PNG 每行需要添加一个过滤字节（0 = 无过滤）
  for (let y = 0; y < height; y++) {
    rawData.push(0);  // 过滤字节
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      // 依次写入 R, G, B, A 四个字节
      rawData.push(rgbaData[idx], rgbaData[idx + 1], rgbaData[idx + 2], rgbaData[idx + 3]);
    }
  }

  // === 压缩图像数据（使用 zlib deflate） ===
  const zlib = require('zlib');
  const compressed = zlib.deflateSync(Buffer.from(rawData));

  // === 创建所有数据块并拼接 ===
  const ihdrChunk = createChunk('IHDR', ihdr);  // 图像头
  const idatChunk = createChunk('IDAT', compressed);  // 图像数据（压缩后）
  const iendChunk = createChunk('IEND', Buffer.alloc(0));  // 图像结束

  // 拼接：签名 + IHDR + IDAT + IEND
  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

// 生成 PNG 数据并写入文件
const png = createPNG(size, size, Buffer.from(canvas));
fs.writeFileSync(path.join(__dirname, 'icon.png'), png);
console.log('Icon created: icon.png');
