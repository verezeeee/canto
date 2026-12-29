// Gera resources/icon.png (256) e resources/tray.png (32): a nota do badge.
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

const NOTE = [0xd9, 0xeb, 0xcf], INK = [0x1f, 0x3a, 0x1b]
const LINES = [[0.36, 0.7], [0.5, 0.7], [0.64, 0.52]] // altura e fim de cada linha

function color(x, y) {
  // Nota de cantos arredondados com três linhas escritas.
  const [m, r] = [0.06, 0.24]
  const dx = Math.max(m + r - x, x - (1 - m - r), 0)
  const dy = Math.max(m + r - y, y - (1 - m - r), 0)
  if (Math.hypot(dx, dy) > r) return null
  const written = LINES.some(([ly, end]) => Math.hypot(x - Math.min(Math.max(x, 0.3), end), y - ly) < 0.038)
  return written ? INK : NOTE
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
