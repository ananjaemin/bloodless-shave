// 신중한, 보통, 급한 이발사가 맨 얼굴과 거품 바른 얼굴을 한 손님씩 면도해 본다. 난이도 상수를 고칠 때 베임과 시간을 비교한다.
//   node tools/bot.mjs [판 수]
import { open } from './host.mjs'
const W = 1440, H = 810, tan = Math.tan(12 * Math.PI / 180), eye = [0, -.12, 3.30 / (2 * tan) + .6]
const l = Math.hypot(.035, 1), c = 1 / l, s = .035 / l
export const ray = (x, y) => { const a = (x / W * 2 - 1) * tan * W / H, b = (1 - y / H * 2 - .015) * tan, d = [a, b * c - s, -b * s - c], m = Math.hypot(...d); return [...eye, ...d.map(v => v / m)] }
const BARBERS = { 신중: { speed: 260, wobble: 2, lift: .85, passes: 3 }, 보통: { speed: 480, wobble: 5, lift: 1, passes: 3 }, 급함: { speed: 1100, wobble: 12, lift: 2, passes: 3 } }
const POSES = [[0, 0], [.95, .05], [-.95, .05], [0, .72]]
const runs = +process.argv[2] || 6, dt = 1 / 60
for (const foam of [false, true]) for (const [name, b] of Object.entries(BARBERS)) {
  const all = []; let suds = 0
  for (let k = 0; k < runs; k++) {
    const g = await open(101 + k); let seed = k * 77 + 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    let r = g.report(), peak = 0
    const tick = (x, y, held) => { g.step(dt, ray(x, y), held); r = g.report(); peak = Math.max(peak, r[10]) }
    const idle = (x, y, t) => { for (let i = 0; i < t * 60; i++) tick(x, y, 0) }
    if (foam) {
      g.e.sv_tool(g.w, 1)
      for (const [yaw, pitch] of POSES) { g.e.sv_pose(g.w, yaw, pitch); idle(720, 420, .6); for (let r = 0; r < 12; r++) for (let i = 0; i <= 14; i++) { const x = 590 + (r % 2 ? 14 - i : i) * 19, y = 350 + r * 26; tick(x, y, g.touches(ray(x, y)) ? 1 : 0) } idle(720, 420, .1) }
      suds += r[60] / runs; g.e.sv_tool(g.w, 0)
    }
    for (let pass = 0; pass < b.passes; pass++) for (const [yaw, pitch] of POSES) {
      g.e.sv_pose(g.w, yaw, pitch); idle(720, 420, .7)
      for (let x = 520; x <= 920; x += 58) {
        const up = pass % 2 === 1, y0 = up ? 640 : 330, y1 = up ? 330 : 640, dir = Math.sign(y1 - y0), px = x + (rnd() - .5) * 20
        idle(px, y0, .18); let y = y0
        while ((y1 - y) * dir > 0) {
          y += dir * b.speed * dt * (.7 + rnd() * .6); const jx = px + (rnd() - .5) * b.wobble; const on = g.touches(ray(jx, y)); tick(jx, y, on ? 1 : 0)
          if (r[11] >= b.lift) idle(jx, y, .16)
          if (r[13] < .02) break
        }
        idle(px, y, .05)
      }
      if (r[13] < .02) break
    }
    all.push({ left: r[13], nick: r[14], lost: r[15], time: r[16], style: r[55], peak }); g.events()
  }
  const avg = f => (all.reduce((a, o) => a + f(o), 0) / all.length)
  console.log(foam ? `거품 ${(suds * 100).toFixed(0)}%` : '맨살', name, `남은 수염 ${(avg(o => o.left) * 100).toFixed(1)}%`, `베임 ${avg(o => o.nick).toFixed(1)}번 (${Math.min(...all.map(o => o.nick))}~${Math.max(...all.map(o => o.nick))})`, `피 ${avg(o => o.lost).toFixed(2)}mL`, `시간 ${avg(o => o.time).toFixed(0)}초`, `모양 ${all.map(o => o.style).join(',')}`)
}
