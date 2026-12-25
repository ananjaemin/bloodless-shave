// Node에서 game.wasm을 돌리는 얇은 호스트. 봇과 검사가 함께 쓴다.
import fs from 'node:fs'
export async function open(seed = 7) {
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(new URL('../dist/game.wasm', import.meta.url)), {})
  const e = instance.exports
  e.__wasm_call_ctors?.()
  const make = n => { const p = e.blood_alloc(n, 16) >>> 0; if (!p) throw Error('alloc'); return p }
  const size = e.sv_size(), w = make(size), ray = make(24), hud = make(384), ev = make(32 * 24)
  new Uint8Array(e.memory.buffer, w, size).fill(0)
  const f32 = (p, n) => new Float32Array(e.memory.buffer, p, n)
  const t0 = performance.now(); e.sv_open(w, seed); const boot = performance.now() - t0
  const set = r => f32(ray, 6).set(r)
  return {
    e, w, size, boot, make, f32,
    touches: r => { set(r); return e.sv_touches(w, ray, 6) },
    step(dt, r, held) { set(r); e.sv_step(w, dt, ray, 6, held) },
    report() { e.sv_report(w, hud, 96); return f32(hud, 96).slice() },
    events() { const n = e.sv_events(w, ev, 32); return Array.from({ length: n }, (_, i) => Array.from(f32(ev + i * 24, 6))) },
  }
}
