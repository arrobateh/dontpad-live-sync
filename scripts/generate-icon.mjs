import { Buffer } from 'node:buffer';
import { writeFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { deflateSync } from 'node:zlib';

const SIZE = 128;
const pixels = Buffer.alloc(SIZE * SIZE * 4);

function setPixel(x, y, color) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const offset = (y * SIZE + x) * 4;
  pixels[offset] = color[0];
  pixels[offset + 1] = color[1];
  pixels[offset + 2] = color[2];
  pixels[offset + 3] = 255;
}

function roundedRect(x, y, width, height, radius, color) {
  for (let py = Math.floor(y); py < Math.ceil(y + height); py++) {
    for (let px = Math.floor(x); px < Math.ceil(x + width); px++) {
      const cx = Math.max(x + radius, Math.min(px + 0.5, x + width - radius));
      const cy = Math.max(y + radius, Math.min(py + 0.5, y + height - radius));
      if ((px + 0.5 - cx) ** 2 + (py + 0.5 - cy) ** 2 <= radius ** 2) setPixel(px, py, color);
    }
  }
}

function polygon(points, color) {
  const minX = Math.floor(Math.min(...points.map(([x]) => x)));
  const maxX = Math.ceil(Math.max(...points.map(([x]) => x)));
  const minY = Math.floor(Math.min(...points.map(([, y]) => y)));
  const maxY = Math.ceil(Math.max(...points.map(([, y]) => y)));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (
          yi > y + 0.5 !== yj > y + 0.5 &&
          x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi
        )
          inside = !inside;
      }
      if (inside) setPixel(x, y, color);
    }
  }
}

function line(x1, y1, x2, y2, width, color) {
  const minX = Math.floor(Math.min(x1, x2) - width);
  const maxX = Math.ceil(Math.max(x1, x2) + width);
  const minY = Math.floor(Math.min(y1, y2) - width);
  const maxY = Math.ceil(Math.max(y1, y2) + width);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const t =
        lengthSquared === 0
          ? 0
          : Math.max(0, Math.min(1, ((x + 0.5 - x1) * dx + (y + 0.5 - y1) * dy) / lengthSquared));
      const px = x1 + t * dx;
      const py = y1 + t * dy;
      if ((x + 0.5 - px) ** 2 + (y + 0.5 - py) ** 2 <= (width / 2) ** 2) setPixel(x, y, color);
    }
  }
}

function arc(startDegrees, endDegrees, color) {
  const center = 64;
  const radius = 47;
  const start = (startDegrees * Math.PI) / 180;
  const end = (endDegrees * Math.PI) / 180;
  let previous;
  for (let angle = start; angle <= end; angle += 0.025) {
    const point = [center + Math.cos(angle) * radius, center + Math.sin(angle) * radius];
    if (previous) line(previous[0], previous[1], point[0], point[1], 5, color);
    previous = point;
  }
  const tip = [center + Math.cos(end) * radius, center + Math.sin(end) * radius];
  const tangent = [-Math.sin(end), Math.cos(end)];
  const normal = [Math.cos(end), Math.sin(end)];
  polygon(
    [
      [tip[0] + tangent[0] * 8, tip[1] + tangent[1] * 8],
      [tip[0] - tangent[0] * 4 + normal[0] * 6, tip[1] - tangent[1] * 4 + normal[1] * 6],
      [tip[0] - tangent[0] * 4 - normal[0] * 6, tip[1] - tangent[1] * 4 - normal[1] * 6],
    ],
    color,
  );
}

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const mix = y / (SIZE - 1);
    setPixel(x, y, [
      Math.round(13 + mix * 3),
      Math.round(105 + mix * 65),
      Math.round(183 + mix * 49),
    ]);
  }
}

const cyan = [91, 231, 244];
const paper = [248, 253, 255];
const ink = [26, 132, 190];
arc(-145, 20, cyan);
arc(35, 200, cyan);
roundedRect(39, 24, 50, 80, 8, [5, 65, 130]);
roundedRect(36, 20, 50, 80, 8, paper);
polygon(
  [
    [69, 20],
    [86, 37],
    [69, 37],
  ],
  [177, 235, 246],
);
line(47, 49, 73, 49, 4, ink);
line(47, 61, 75, 61, 4, ink);
line(47, 73, 67, 73, 4, ink);
roundedRect(47, 82, 28, 4, 2, cyan);

const scanlines = Buffer.alloc(SIZE * (1 + SIZE * 4));
for (let y = 0; y < SIZE; y++) {
  const row = y * (1 + SIZE * 4);
  scanlines[row] = 0;
  pixels.copy(scanlines, row + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}
const header = Buffer.alloc(13);
header.writeUInt32BE(SIZE, 0);
header.writeUInt32BE(SIZE, 4);
header[8] = 8;
header[9] = 6;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', header),
  chunk('IDAT', deflateSync(scanlines)),
  chunk('IEND', Buffer.alloc(0)),
]);

await writeFile(new URL('../resources/icon.png', import.meta.url), png);
console.log('Generated resources/icon.png (128x128 PNG)');
