import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

function png(size, paint) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1)
    raw[row] = 0
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = paint(x, y, size)
      const index = row + 1 + x * 4
      raw[index] = r
      raw[index + 1] = g
      raw[index + 2] = b
      raw[index + 3] = a
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const length = Buffer.alloc(4)
    length.writeUInt32BE(body.length - 4)
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const table = new Uint32Array(256)
for (let n = 0; n < 256; n += 1) {
  let c = n
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  table[n] = c
}
function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function note(x, y, size) {
  const margin = size * 0.14
  const left = margin
  const top = margin * 1.15
  const right = size - margin
  const bottom = size - margin * 0.85
  const inside = x >= left && x <= right && y >= top && y <= bottom
  const tape = x > size * 0.34 && x < size * 0.66 && y > size * 0.1 && y < size * 0.22
  if (tape) return [255, 248, 236, 210]
  if (!inside) return [243, 230, 212, 255]
  const line = y > size * 0.48 && y < size * 0.52 && x > size * 0.3 && x < size * 0.7
  const line2 = y > size * 0.58 && y < size * 0.62 && x > size * 0.3 && x < size * 0.55
  if (line || line2) return [58, 42, 8, 255]
  return [255, 229, 106, 255]
}

for (const size of [180, 192, 512]) {
  const name = size === 180 ? 'public/apple-touch-icon.png' : `public/pwa-${size}.png`
  writeFileSync(name, png(size, note))
}
console.log('ikony gotowe')
