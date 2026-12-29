// Gera resources/icon.png (256) e resources/tray.png (32): a dobra da folha.
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

const PAPER = [0xe3, 0xec, 0xdc], FOLD = [0x8f, 0xb0, 0x7f], INK = [0x1d, 0x2b, 0x4a]

function color(x, y) {
  // Folha com o canto inferior direito dobrado sobre si.
  if (x < 0.08 || y < 0.08 || x > 0.92 || y > 0.92) return null
  if (x + y > 1.34) return null
  if (x + y > 1.29) return INK
  if (x > 0.42 && y > 0.42) return FOLD
  if (x < 0.14 || y < 0.14 || x > 0.86 || y > 0.86) return INK
  return PAPER
}

function png(size) {
  const N = 4
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const sum = [0, 0, 0]
    let hits = 0
    for (let sy = 0; sy < N; sy++) for (let sx = 0; sx < N; sx++) {
      const c = color((px + (sx + 0.5) / N) / size, (py + (sy + 0.5) / N) / size)
      if (c) { hits++; c.forEach((v, i) => (sum[i] += v)) }
    }
    const o = py * (size * 4 + 1) + 1 + px * 4
    if (hits) sum.forEach((v, i) => (raw[o + i] = Math.round(v / hits)))
    raw[o + 3] = Math.round((hits / (N * N)) * 255)
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))
  ])
}

writeFileSync('resources/icon.png', png(256))
writeFileSync('resources/tray.png', png(32))
