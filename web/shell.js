// 입력을 Blood에 넘기고, Blood가 돌려준 목록을 화면과 스피커로 보내는 껍데기.
(async () => {
const $ = s => document.querySelector(s), body = document.body
const fatal = m => { const d = document.createElement('div'); d.id = 'fatal'; d.textContent = m; body.append(d) }
const store = { get(k) { try { return localStorage.getItem(k) } catch { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch {} } }
const view = $('#view')
const gl = view.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' })
if (!gl) return fatal(TEXT.noGL)

// ── Blood ──
const { instance } = await WebAssembly.instantiate(Uint8Array.from(atob(WASM), c => c.charCodeAt(0)), {})
const e = instance.exports; e.__wasm_call_ctors?.()
const make = n => { const p = e.blood_alloc(n, 16) >>> 0; if (!p) throw Error(TEXT.noMemory); return p }
const F = (p, n) => new Float32Array(e.memory.buffer, p, n)
const SKIN = 832 * 544 * 4, HAIRS = 15000, PIECES = 5000, BLOBS = 96
const w = make(e.sv_size()); new Uint8Array(e.memory.buffer, w, e.sv_size()).fill(0)
const at = { ray: make(24), hud: make(384), ev: make(32 * 24), bend: make(HAIRS * 16), bit: make(PIECES * 32), blob: make(BLOBS * 48), stain: make(24 * 12), skin: make(SKIN), bstate: make(48 * 4), bpins: make(10 * 64), btracks: make(48 * 16) }
e.sv_open(w, (Date.now() & 0x7fffffff) | 1)
const G = makeRenderer(gl, {
  mesh(id) {
    const V = 90000, T = 540000, vs = make(V * 40), ts = make(T * 4), sz = make(8)
    e.sv_mesh(id, vs, V, ts, T, sz, 2)
    const [nv, ni] = new Uint32Array(e.memory.buffer, sz, 2)
    if (!nv) throw Error(TEXT.noMesh)
    const out = { vs: F(vs, nv * 10).slice(), tris: new Uint32Array(e.memory.buffer, ts, ni).slice() }
    e.blood_free(vs, V * 40); e.blood_free(ts, T * 4); e.blood_free(sz, 8); return out
  },
  shell() { const p = make(1024000), n = e.sv_shell(w, p, 256000), out = F(p, n * 4).slice(); e.blood_free(p, 1024000); return out },
  strands() { const p = make(HAIRS * 32), n = e.sv_strands(w, p, HAIRS), out = F(p, n * 8).slice(); e.blood_free(p, HAIRS * 32); return out },
})
// hud 자리 번호. game/visit.blood의 report와 같다.
const I = { yaw: 0, pitch: 1, contact: 7, sense: 8, load: 9, strain: 10, clog: 11, cuts: 12, left: 13, nicked: 14, lost: 15, clock: 16, hover: 17, blade: 24, goal: 36, open: 39, done: 40, regrow: 41, zones: 42, y0: 50, y1: 51, strokes: 52, gap: 53, held: 54, style: 55, yawTo: 56, pitchTo: 57, tool: 59, suds: 60, brushing: 61, slick: 62, foam: 63 }
const hud = new Float32Array(96), bstate = new Float32Array(48), bpins = new Float32Array(160), btracks = new Float32Array(192)
let bowling = false, bowlSnapCam = false

// ── 소리 ──
const RATE = 44100, made = []
// 첫 획에서 멈칫하지 않도록 소리는 미리 하나씩 만들어 둔다.
const SOUNDS = 17
function waves(upto = SOUNDS) {
  for (let id = made.length; id < upto; id++) { const n = e.sv_sound_frames(id, RATE), p = make(n * 4), m = e.sv_sound(id, RATE, p, n); made.push(F(p, m).slice()); e.blood_free(p, n * 4) }
  return made
}
const brew = () => { if (made.length < SOUNDS) { waves(made.length + 1); setTimeout(brew, 30) } else if (!ac) wire() }
let ac, master, bufs = [], loops = [], muted = store.get('svMute') === '1'
const wake = () => { if (!ac) wire(); if (ac && ac.state !== 'running') ac.resume() }
function wire() {
  try { ac = new (window.AudioContext || window.webkitAudioContext)() } catch { return }
  master = ac.createGain(); master.gain.value = muted ? 0 : .9
  const comp = ac.createDynamicsCompressor(); master.connect(comp); comp.connect(ac.destination)
  for (const x of waves()) { const b = ac.createBuffer(1, x.length, RATE); b.copyToChannel(x, 0); bufs.push(b) }
  for (const id of [0, 1, 2, 13]) {
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(); s.buffer = bufs[id]; s.loop = true; g.gain.value = 0
    f.type = 'lowpass'; f.frequency.value = id === 13 ? 1100 : 9000; s.connect(f).connect(g).connect(master); s.start(); loops.push({ s, g, f })
  }
}
function play(id, gain = 1, rate = 1) {
  if (!ac || ac.state !== 'running') return
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = bufs[id]; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g).connect(master); s.start()
}
// 미는 속도, 걸린 털, 팽팽함이 그대로 소리가 된다.
function scrape(h) {
  if (!loops.length) return
  const t = ac.currentTime, set = (l, g, r, f) => { l.g.gain.setTargetAtTime(g, t, .018); l.s.playbackRate.setTargetAtTime(r, t, .03); l.f.frequency.setTargetAtTime(f, t, .03) }
  if (bowling) {
    set(loops[0], 0, 1, 2000); set(loops[1], 0, 1, 1500); set(loops[2], 0, 1, 1300)
    const rolling = bstate[17] === 1 && bstate[29] > -32.2, spd = Math.min(bstate[30] / 24, 1), foam = bstate[36], gut = bstate[26] > .5
    set(loops[3], rolling ? spd * (.58 - foam * .28) : 0, (.72 + spd * .48) * (gut ? .78 : 1), gut ? 420 : (550 + spd * 850) * (1 - foam * .45))
    return
  }
  set(loops[3], 0, 1, 800)
  const wet = h[I.slick] * h[I.contact], v = h[I.sense], cut = Math.min(h[I.cuts] / 26, 1), s = h[I.strain]
  // 솔은 낮고 부드럽게, 젖은 수건은 조금 더 밝게 쓸린다. 거품 속의 날은 먹먹하게 긁힌다.
  if (h[I.tool]) { const cloth = h[I.tool] === 2; set(loops[0], 0, 1, 2000); set(loops[1], h[I.brushing] ? .05 + Math.min(v * .16, .30) : 0, (cloth ? .74 : .52) + Math.min(v, 3) * .12, (cloth ? 1500 : 900) + v * 520); set(loops[2], 0, 1, 1300); return }
  set(loops[0], Math.sqrt(cut) * (.85 - wet * .25), .72 + Math.min(v, 2.5) * .26 + s * .12, (3800 + v * 2600) * (1 - wet * .45))
  set(loops[1], Math.min(v * .34, .42) * (1 - cut * .5), .8 + Math.min(v, 3) * .22 - wet * .14, (1500 + v * 1900) * (1 - wet * .40))
  set(loops[2], h[I.contact] ? Math.max(s - .32, 0) * .62 : 0, .8 + s * .75, 1300 + s * 1800)
}
const setMute = m => { muted = m; store.set('svMute', m ? '1' : '0'); if (master) master.gain.setTargetAtTime(m ? 0 : .9, ac.currentTime, .02); $('#mute').textContent = m ? TEXT.unmute : TEXT.mute; $('#b-mute').textContent = m ? TEXT.unmute : TEXT.mute }
setMute(muted)

// ── 화면 ──
let cap = 2, slow = 0, W = 0, H = 0, dpr = 1, cx = 0, cy = 0, zoom = 1, last = 0
const ease = (a, b, k) => a + (b - a) * k
function measure() {
  const want = Math.min(devicePixelRatio || 1, cap)
  if (innerWidth === W && innerHeight === H && dpr === want) return
  W = innerWidth; H = innerHeight; dpr = want
  view.width = Math.max(Math.round(W * dpr), 2); view.height = Math.max(Math.round(H * dpr), 2)
  document.documentElement.style.setProperty('--u', Math.min(W, H * 1.7) / 100 + 'px')
  G.paintWood(view.width, view.height); G.frame(W, H, 0, 0, 1)
  const a = G.project(0, 0, 0), b = G.project(0, 1, 0); e.sv_hand(w, 225 / Math.max((b[1] - a[1]) * H / 2, 1))
}
const shapeOf = over => { const tall = W < H; return over ? (tall ? [0, .30, .86] : [-Math.min(320 / W, .46), -.02, 1]) : (tall ? [0, .06, 1] : [0, .015, 1]) }
const px = p => [(p[0] * .5 + .5) * W, (.5 - p[1] * .5) * H]

// ── 입력 ──
let mx = 0, my = 0, held = false, spin = null, ptr = null, keys = new Set(), touch = false, inside = false
let bdrag = null // 볼링 조준·튕기기 제스처
const rayAt = (x, y) => G.ray(x / W * 2 - 1, 1 - y / H * 2)
const hits = (x, y) => { F(at.ray, 6).set(rayAt(x, y)); return e.sv_touches(w, at.ray, 6) }
const pose = (y, p) => e.sv_pose(w, y, p)
function move(ev) {
  touch = ev.pointerType === 'touch'; mx = ev.clientX; inside = true
  if (!touch) { my = ev.clientY; return }
  const off = Math.min(24, H * .03), y = ev.clientY
  my = hits(mx, y - off) ? y - off : hits(mx, y - off * .5) ? y - off * .5 : hits(mx, y) ? y : y - off
}
function bowlLaunch(d, now) {
  const pts = d.pts, a = pts[Math.max(0, pts.length - 6)], b = pts[pts.length - 1]
  const dt = Math.max((b.t - a.t) / 1000, .016), vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt
  const totalUp = d.y0 - b.y, upSpd = Math.max(-vy, totalUp / Math.max((now - d.t0) / 1000, .08))
  const spd = Math.min(Math.max((upSpd - 220) / 1250, .46), 1.0)
  const ang = Math.min(Math.max((b.x - d.ax0) / Math.max(totalUp * 1.15, 160), -.32), .32)
  const early = pts[Math.min(pts.length - 1, Math.floor(pts.length * .5))]
  const curve = (b.x - early.x) - (early.x - d.ax0)
  const sp = Math.min(Math.max(curve / 160 + vx * .00025, -1), 1)
  e.sv_bowl_throw(w, spd, ang, sp)
  bdrag = null; body.classList.remove('aiming')
}
view.addEventListener('pointerdown', ev => {
  if (ptr !== null || ev.button > 2) return
  wake(); ptr = ev.pointerId; try { view.setPointerCapture(ptr) } catch {}
  if (bowling) {
    if (bstate[17] === 0) {
      const t = performance.now()
      bdrag = { x0: ev.clientX, y0: ev.clientY, ax0: ev.clientX, t0: t, aim0: bstate[31], up: false, pts: [{ x: ev.clientX, y: ev.clientY, t }] }
      body.classList.add('aiming')
    } else if (bstate[17] >= 2) {
      e.sv_bowl_next(w); bowlSnapCam = true
    }
    return
  }
  move(ev)
  if (hud[I.done] || hud[I.regrow] || ev.button || !hits(mx, my)) { spin = [ev.clientX, ev.clientY, hud[I.yawTo], hud[I.pitchTo]]; body.classList.add('spin'); if (!hud[I.done]) tip.spun = true }
  else { held = true; begin() }
})
view.addEventListener('pointermove', ev => {
  if (ptr !== null && ev.pointerId !== ptr) return
  if (bowling) {
    if (!bdrag || bstate[17] !== 0) return
    const t = performance.now(), dx = ev.clientX - bdrag.x0, dy = ev.clientY - bdrag.y0
    bdrag.pts.push({ x: ev.clientX, y: ev.clientY, t }); if (bdrag.pts.length > 14) bdrag.pts.shift()
    if (!bdrag.up && dy < -26) { bdrag.up = true; bdrag.ax0 = ev.clientX }
    if (!bdrag.up) {
      const nx = bdrag.aim0 + dx / Math.min(W, 560) * 6.4
      e.sv_bowl_aim(w, nx, 0, 0)
    } else {
      const up = Math.max(-dy, 1), ang = Math.min(Math.max((ev.clientX - bdrag.ax0) / Math.max(up * 1.15, 160), -.32), .32)
      const p0 = bdrag.pts[0], p1 = bdrag.pts[bdrag.pts.length - 1]
      const dt = Math.max((p1.t - p0.t) / 1000, .02), upV = -(p1.y - p0.y) / dt
      e.sv_bowl_aim(w, bstate[31], ang, 0)
      if (dy < -78 && upV > 900) bowlLaunch(bdrag, t)
    }
    return
  }
  if (spin) pose(spin[2] + (ev.clientX - spin[0]) * .0062, spin[3] - (ev.clientY - spin[1]) * .0052)
  move(ev)
})
const drop = ev => {
  if (ev.pointerId !== ptr) return
  if (bowling && bdrag) {
    const dy = ev.clientY - bdrag.y0
    if (bstate[17] === 0 && dy < -42) bowlLaunch(bdrag, performance.now())
    else { bdrag = null; body.classList.remove('aiming') }
  }
  ptr = null; held = false; spin = null; body.classList.remove('spin'); if (ev.pointerType === 'touch') inside = false
}
view.addEventListener('pointerup', drop); view.addEventListener('pointercancel', drop); view.addEventListener('lostpointercapture', drop)
view.addEventListener('contextmenu', ev => ev.preventDefault())
document.addEventListener('pointerleave', () => { if (!held) inside = false })
addEventListener('blur', () => { held = false; spin = null; ptr = null; bdrag = null; keys.clear(); body.classList.remove('spin', 'aiming') })
addEventListener('keydown', ev => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return
  const k = ev.code
  if (bowling) {
    if (/^(ArrowLeft|ArrowRight|Key[ADQE])$/.test(k)) { keys.add(k); ev.preventDefault() }
    else if (k === 'Space' || k === 'Enter') { ev.preventDefault(); wake(); $('#b-roll').click() }
    else if (k === 'Escape') exitBowl()
    else if (k === 'KeyM') setMute(!muted)
    return
  }
  if (/^(Arrow|Key[WASD]$)/.test(k)) { keys.add(k); tip.spun = true; ev.preventDefault() }
  else if (k === 'KeyM') setMute(!muted)
  else if (k === 'KeyF') take(hud[I.tool] === 1 ? 0 : 1)
  else if (k === 'KeyR') take(hud[I.tool] === 2 ? 0 : 2)
  else if (/^Digit[1-4]$/.test(k)) document.querySelectorAll('#poses button')[k.slice(5) - 1].click()
})
addEventListener('keyup', ev => keys.delete(ev.code))
for (const b of document.querySelectorAll('#poses button')) b.onclick = () => { wake(); play(11); pose(+b.dataset.yaw, +b.dataset.pitch); tip.spun = true }
// 면도기, 거품솔, 헹구기
function take(id) { if (hud[I.done] || hud[I.regrow]) return; wake(); play(11, 1, 1 + id * .2); e.sv_tool(w, id); held = false; if (id === 1 && !tip.brush) { tip.brush = true; body.classList.remove('intro'); say(TEXT.tipBrush, 4) } }
for (const b of document.querySelectorAll('#kit button')) b.onclick = () => take(+b.dataset.tool)
$('#mute').onclick = () => { wake(); setMute(!muted) }
$('#b-mute').onclick = () => { wake(); setMute(!muted) }
$('#done').onclick = () => { wake(); e.sv_finish(w); held = false; finish() }
$('#again').onclick = () => { wake(); play(10, .9); e.sv_again(w); body.classList.remove('over'); $('#card').hidden = true }
$('#photo').onclick = snapshot
$('#b-photo').onclick = snapshot
function enterBowl() {
  wake(); play(11, .9, 1.15); e.sv_bowl_enter(w); bowling = true; bowlSnapCam = true; held = false; bdrag = null
  body.classList.add('bowl'); $('#bowl-ui').hidden = false; $('#b-banner').hidden = true; renderTraits()
}
function exitBowl() {
  wake(); play(11, .8, .85); e.sv_bowl_exit(w); bowling = false; bdrag = null
  body.classList.remove('bowl', 'aiming'); $('#bowl-ui').hidden = true; finish()
}
$('#bowl').onclick = enterBowl
$('#b-back').onclick = exitBowl
$('#b-roll').onclick = () => {
  wake()
  if (bstate[17] === 0) e.sv_bowl_throw(w, .82, bstate[32], bstate[33])
  else if (bstate[17] >= 2) { play(11); e.sv_bowl_next(w); bowlSnapCam = true }
}

// ── 문구 ── (web/text.json)
const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k])
const ZONES = ['mustache', 'chin', 'cheek', 'cheek', 'neck', 'brow', 'brow', 'face', 'scalp', 'forehead', 'nose', 'ear']
const tip = { rinse: false, brush: false, dry: false, santa: false, spun: false, clog: false, tight: false, stub: false, paper: false, until: 0, wait: 0 }
function say(text, sec) { const h = $('#hint'); h.textContent = text; h.classList.add('on'); tip.until = last + sec * 1000 }
function begin() { if (body.classList.contains('intro')) { body.classList.remove('intro'); setTimeout(() => { if (hud[I.strokes] < 3 && !hud[I.tool]) say(TEXT.tipShave, 5) }, 500) } }
function coach() {
  if (body.classList.contains('over')) return
  const h = hud, on = last < tip.until
  if (!on) $('#hint').classList.remove('on')
  if (h[I.open] && !tip.paper) { tip.paper = true; return say(TEXT.tipPaper, 6) }
  if (h[I.suds] > .90 && !tip.santa && h[I.left] > .5) { tip.santa = true; return say(TEXT.tipSanta, 6) }
  if (on) return
  if (!tip.brush && !tip.dry && h[I.nicked] > 0 && h[I.suds] < .05) { tip.dry = true; return say(TEXT.tipDry, 6) }
  if (h[I.strain] > .62 && !tip.tight) { tip.tight = true; return say(TEXT.tipTight, 4) }
  if (h[I.clog] > .92 && !tip.clog) { tip.clog = true; return say(TEXT.tipClog, 4) }
  if (h[I.left] < .80 && !tip.spun) { tip.spun = true; return say(TEXT.tipTurn, 5) }
  if (h[I.left] < .50 && !tip.stub) { tip.stub = true; return say(TEXT.tipStub, 6) }
  if (h[I.left] < .12 && h[I.foam] > .002 && !tip.rinse) { tip.rinse = true; return say(TEXT.tipRinse, 6) }
  if (h[I.left] < .035 && h[I.foam] < .002 && !tip.end && h[I.strokes]) { tip.end = true; say(TEXT.tipEnd, 8) }
}
function error(ev) {
  const [x, y] = px(G.project(ev[3], ev[4], ev[5])), s = document.createElement('span')
  s.textContent = `error: unexpected blood at ${ZONES[ev[1]]}:${ev[2]}`; s.style.top = Math.max(y, 60) + 'px'; $('#errors').append(s); s.style.left = Math.max(4, Math.min(x, W - s.offsetWidth - 22)) + 'px'
  s.onanimationend = () => s.remove()
}
function result() {
  const h = hud, bare = h[I.zones + 5] < .5 && h[I.zones + 6] < .5, one = !bare && (h[I.zones + 5] < .5 || h[I.zones + 6] < .5)
  const clean = h[I.style] === 0, st = TEXT.styles[h[I.style]], n = h[I.nicked]
  let title = st[0], note = st[1]
  if (clean && !n) [title, note] = TEXT.perfect
  if (bare) { title += TEXT.noBrows; note = TEXT.browNote } else if (one) { title += TEXT.oneBrow; note = TEXT.browNote }
  const s = Math.round(h[I.clock])
  return { title, note, cut: Math.min(100, Math.round((1 - h[I.left]) * 100)) + '%', nick: n ? fill(TEXT.spots, { n }) : TEXT.none, lost: h[I.lost] ? h[I.lost].toFixed(2) + ' mL' : '0 mL', time: fill(s >= 60 ? TEXT.mins : TEXT.secs, { m: s / 60 | 0, s: s % 60 }) }
}
function finish() {
  e.sv_report(w, at.hud, 96); hud.set(F(at.hud, 96)); const r = result()
  $('#card h2').textContent = r.title; $('#card p').textContent = r.note
  for (const k of ['cut', 'nick', 'lost', 'time']) $('#c-' + k).textContent = r[k]
  body.classList.add('over'); $('#card').hidden = false; $('#hint').classList.remove('on'); play(9)
}
let snap = false
function snapshot() { wake(); play(11); snap = true }
function renderTraits() {
  e.sv_bowl_state(w, at.bstate, 48); bstate.set(F(at.bstate, 48))
  const list = [], rem = bstate[34], asym = bstate[35], foam = bstate[36], blood = bstate[37], brows = bstate[38]
  if (rem < .08) list.push([TEXT.bTrBald, false])
  else if (rem > .72) list.push([TEXT.bTrBeard, false])
  if (asym > .24) list.push([TEXT.bTrHookR, false])
  else if (asym < -.24) list.push([TEXT.bTrHookL, false])
  if (foam > .15) list.push([TEXT.bTrFoam, false])
  if (blood > .10) list.push([TEXT.bTrBlood, true])
  if (brows > 0) list.push([TEXT.bTrNoBrow, true])
  const box = $('#b-traits'); box.innerHTML = ''
  for (const [label, red] of list) { const s = document.createElement('span'); s.textContent = label; if (red) s.className = 'red'; box.append(s) }
}
let lastBowlKey = ''
function updateBowlUI() {
  const phase = bstate[17], th = bstate[18], fr = bstate[19], f1 = bstate[20], fp = bstate[21], tot = bstate[22], code = bstate[25]
  const key = `${phase}|${th}|${fr}|${f1}|${fp}|${tot}|${code}`
  if (key === lastBowlKey) return; lastBowlKey = key
  $('#b-frame').textContent = 'F' + fr
  const b1 = $('#b-t1'), b2 = $('#b-t2')
  if (th === 1 && phase < 2) { b1.textContent = '·'; b2.textContent = '·'; b1.className = 'box'; b2.className = 'box' }
  else if (code === 1) { b1.textContent = 'X'; b2.textContent = ' '; b1.className = 'box hit'; b2.className = 'box' }
  else if (th === 1) { b1.textContent = f1 ? f1 : '-'; b2.textContent = '·'; b1.className = 'box'; b2.className = 'box' }
  else if (phase < 2) { b1.textContent = f1 ? f1 : '-'; b2.textContent = '·'; b1.className = 'box'; b2.className = 'box' }
  else { b1.textContent = f1 ? f1 : '-'; b2.textContent = fp === 10 ? '/' : (fp - f1 ? fp - f1 : '-'); b1.className = 'box'; b2.className = fp === 10 ? 'box hit' : 'box' }
  $('#b-total b').textContent = tot + (th === 1 && phase === 2 ? f1 : 0)
  $('#b-hint').classList.toggle('off', phase !== 0)
  const roll = $('#b-roll')
  roll.disabled = phase === 1
  roll.textContent = phase <= 1 ? TEXT.bRoll : (phase === 2 ? TEXT.bNext : TEXT.bAgain)
  const ban = $('#b-banner')
  if (phase >= 2) {
    let call = fill(TEXT.bScoreCall, { n: fp }), note = ''
    if (code === 1) {
      call = TEXT.bStrike
      note = bstate[38] > 0 ? TEXT.bNoteStrikeBrow : bstate[37] > .15 ? TEXT.bNoteStrikeBlood : bstate[36] > .18 ? TEXT.bNoteStrikeFoam : TEXT.bNoteStrike
    } else if (code === 2) { call = TEXT.bSpare; note = TEXT.bNoteSpare }
    else if (code === 3) { call = TEXT.bGutter; note = Math.abs(bstate[35]) > .24 ? TEXT.bNoteGutterHook : TEXT.bNoteGutter }
    else note = phase === 2 ? fill(TEXT.bNoteOpen, { n: f1 }) : fill(TEXT.bNoteFrame, { n: fp })
    $('#b-call').textContent = call; $('#b-note').textContent = note; ban.hidden = false
  } else ban.hidden = true
}
function savePhoto() {
  const c = document.createElement('canvas'), s = 1080; c.width = c.height = s; const g = c.getContext('2d')
  if (bowling) {
    const size = Math.min(view.width, view.height), x = (view.width - size) / 2, y = (view.height - size) / 2
    g.drawImage(view, x, y, size, size, 0, 0, s, s)
    g.fillStyle = '#101318'; g.fillRect(0, s - 150, s, 150); g.fillStyle = '#f4ecd8'; g.textBaseline = 'middle'
    const call = bstate[17] >= 2 ? $('#b-call').textContent : `${bstate[39]} / 10`
    g.font = '60px Hyeon'; g.fillText(call, 44, s - 74); g.font = '30px Hyeon'; g.textAlign = 'right'
    g.fillText(fill(TEXT.bPhotoLine, { f: bstate[19], call }), s - 44, s - 96); g.fillText(TEXT.title, s - 44, s - 52)
    c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = TEXT.bFile; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) })
    return
  }
  const r = result()
  const [hx, hy] = px(G.project(0, -.30, 0)), size = Math.min(view.width, view.height) * .98, x = Math.max(0, Math.min(hx * dpr - size / 2, view.width - size)), y = Math.max(0, Math.min(hy * dpr - size / 2, view.height - size))
  g.drawImage(view, x, y, size, size, 0, 0, s, s)
  g.fillStyle = '#f4ecd8'; g.fillRect(0, s - 150, s, 150); g.fillStyle = '#1c2419'; g.textBaseline = 'middle'
  g.font = '64px Hyeon'; g.fillText(r.title, 44, s - 74); g.font = '30px Hyeon'; g.textAlign = 'right'; g.fillText(fill(TEXT.photoLine, r), s - 44, s - 96); g.fillText(TEXT.title, s - 44, s - 52)
  c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = TEXT.file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) })
}

// ── 한 프레임 ──
const line = $('#tether line'), dot = $('#tether circle')
let shownLeft = -1, shownNick = -1, foamy = false
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min((now - last) / 1000, .05); last = now; measure()
  // 1초 넘게 40fps를 못 내면 해상도를 한 단계 낮춘다.
  slow = dt > .025 ? slow + 1 : Math.max(slow - 2, 0); if (slow > 45 && cap > .75) { cap = Math.max(Math.min(cap, dpr) * .75, .75); slow = 0 }
  if (bowling) {
    if (keys.size && bstate[17] === 0) {
      const has = (...a) => a.some(c => keys.has(c))
      const dx = (has('ArrowRight', 'KeyD') - has('ArrowLeft', 'KeyA')) * dt * 4.2
      const da = (has('KeyE') - has('KeyQ')) * dt * .8
      e.sv_bowl_aim(w, bstate[31] + dx, bstate[32] + da, bstate[33])
    }
    e.sv_step(w, dt, at.ray, 6, 0)
    e.sv_report(w, at.hud, 96); hud.set(F(at.hud, 96))
    e.sv_bowl_state(w, at.bstate, 48); bstate.set(F(at.bstate, 48))
    e.sv_bowl_pins(w, at.bpins, 160); bpins.set(F(at.bpins, 160))
    e.sv_bowl_tracks(w, at.btracks, 192); btracks.set(F(at.btracks, 192))
    const h = hud
    if (h[I.y1] > h[I.y0]) e.sv_skin(w, h[I.y0], h[I.y1], at.skin, SKIN)
    e.sv_bends(w, at.bend, HAIRS); const nblobs = e.sv_blobs(w, at.blob, BLOBS)
    G.drawBowl({ hud: h, y0: h[I.y0], y1: h[I.y1], skin: new Uint8Array(e.memory.buffer, at.skin, SKIN), bends: F(at.bend, HAIRS * 4), blobs: F(at.blob, BLOBS * 12), nblobs, foamy, state: bstate, pins: bpins, tracks: btracks, w: W, h: H, snapCam: bowlSnapCam }, now / 1000, dt)
    bowlSnapCam = false
    if (snap) { snap = false; savePhoto() }
    const n = e.sv_events(w, at.ev, 32), evs = Array.from({ length: n }, (_, i) => Array.from(F(at.ev + i * 24, 6)))
    for (const ev of evs) {
      if (ev[0] === 10) { play(14, .45 + ev[1] * .55, .88 + Math.random() * .24); try { navigator.vibrate?.(25) } catch {} }
      else if (ev[0] === 11) play(15, .85, .95 + Math.random() * .1)
      else if (ev[0] === 12) { play(16, 1, 1); try { navigator.vibrate?.([40, 30, 80]) } catch {} }
      else if (ev[0] === 13) play(16, .8, .92)
      else if (ev[0] === 14) play(11, .55, .72)
    }
    scrape(h); updateBowlUI(); first = false; return
  }
  const over = body.classList.contains('over'), [tx, ty, tz] = shapeOf(over), k = first ? 1 : 1 - Math.exp(-dt * 6)
  cx = ease(cx, tx, k); cy = ease(cy, ty, k); zoom = ease(zoom, tz, k); G.frame(W, H, cx, cy, zoom)
  if (keys.size) { const has = (...a) => a.some(c => keys.has(c)), s = dt * 1.9; pose(hud[I.yawTo] + (has('ArrowLeft', 'KeyA') - has('ArrowRight', 'KeyD')) * s, hud[I.pitchTo] + (has('ArrowUp', 'KeyW') - has('ArrowDown', 'KeyS')) * s) }
  if (!inside && !held) { const t = now / 1000; mx = W * (W < H ? .80 : .635) + Math.sin(t * .9) * 8; my = H * (W < H ? .60 : .60) + Math.cos(t * 1.3) * 7 }
  F(at.ray, 6).set(rayAt(mx, my)); e.sv_step(w, dt, at.ray, 6, held ? 1 : 0)
  e.sv_report(w, at.hud, 96); hud.set(F(at.hud, 96)); const h = hud
  if (h[I.y1] > h[I.y0]) e.sv_skin(w, h[I.y0], h[I.y1], at.skin, SKIN)
  e.sv_bends(w, at.bend, HAIRS); const nbits = e.sv_bits(w, at.bit, PIECES), nblobs = e.sv_blobs(w, at.blob, BLOBS); e.sv_stains(w, at.stain, 24)
  // 한 번이라도 솔을 댄 뒤에만 거품을 그린다.
  foamy = !h[I.regrow] && (foamy || h[I.brushing] > 0)
  const away = h[I.gap] > .10 && !held, paper = h[I.hover] > 0 && !held
  body.classList.toggle('away', away)
  G.draw({ hud: h, y0: h[I.y0], y1: h[I.y1], skin: new Uint8Array(e.memory.buffer, at.skin, SKIN), bends: F(at.bend, HAIRS * 4), bits: F(at.bit, PIECES * 8), nbits, blobs: F(at.blob, BLOBS * 12), nblobs, foamy, stains: F(at.stain, 72), hideRazor: over || paper || !!spin || h[I.held] === 2 }, now / 1000)
  if (snap) { snap = false; savePhoto() }
  // 커서와 면도기를 잇는 선. 길어질수록 세게 당기는 중이고, 붉어지면 위험하다.
  const [bx, by] = px(G.project(h[I.blade], h[I.blade + 1], h[I.blade + 2])), s = Math.min(Math.max((h[I.strain] - .15) / .7, 0), 1), on = h[I.contact] > 0
  const col = `rgb(${244 - 50 * s | 0},${236 - 210 * s | 0},${216 - 190 * s | 0})`
  line.style.opacity = on ? 1 : 0; line.style.stroke = col; line.style.strokeWidth = 2 + s * 2.5; for (const [k, v] of [['x1', bx], ['y1', by], ['x2', mx], ['y2', my]]) line.setAttribute(k, v)
  dot.style.opacity = (on || paper) && !over ? 1 : 0; dot.style.fill = paper ? '#fff' : col; dot.setAttribute('r', paper ? 11 : 5); dot.setAttribute('cx', mx); dot.setAttribute('cy', my)
  const n = e.sv_events(w, at.ev, 32), evs = Array.from({ length: n }, (_, i) => Array.from(F(at.ev + i * 24, 6)))
  for (const ev of evs) {
    if (ev[0] === 1) play(3, .7, .95 + Math.random() * .1)
    else if (ev[0] === 2) { if (ev[1] > .06) play(4, .30 + ev[1] * .6, .95 + Math.random() * .1) }
    else if (ev[0] === 3) { play(5, 1); error(ev); try { navigator.vibrate?.(60) } catch {} }
    else if (ev[0] === 4) play(6, .9)
    else if (ev[0] === 5) play(7, .5, .9 + Math.random() * .3)
    else if (ev[0] === 7) play(8, .8)
    else if (ev[0] === 9) play(12, 1)
  }
  scrape(h)
  const left = Math.ceil(h[I.left] * 100 - .4); if (left !== shownLeft) { shownLeft = left; $('#left b').textContent = Math.max(left, 0) }
  if (h[I.nicked] !== shownNick) { shownNick = h[I.nicked]; $('#nicks b').textContent = shownNick; $('#nicks small').textContent = shownNick === 1 ? TEXT.nick : TEXT.nicks; $('#nicks').classList.toggle('cut', shownNick > 0) }
  coach()
  for (const b of document.querySelectorAll('#poses button')) b.setAttribute('aria-pressed', Math.abs(+b.dataset.yaw - h[I.yawTo]) < .06 && Math.abs(+b.dataset.pitch - h[I.pitchTo]) < .06)
  for (const b of document.querySelectorAll('#kit button')) b.setAttribute('aria-pressed', +b.dataset.tool === h[I.tool])
  first = false
}
let first = true
document.addEventListener('visibilitychange', () => { if (document.hidden) { held = false; loops.forEach(l => l.g.gain.setTargetAtTime(0, ac.currentTime, .01)) } })
requestAnimationFrame(t => { last = t; frame(t); setTimeout(brew, 200) })
})().catch(err => { const d = document.createElement('div'); d.id = 'fatal'; d.textContent = TEXT.failed + err.message; document.body.append(d); console.error(err) })
