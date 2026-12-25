// X에 올릴 영상을 만든다. 게임(dist/en.html)을 한 프레임씩 진행시키며 1080x1350 60fps로 찍고, 소리는 게임의 Web Audio를 오프라인으로 합성한다.
//   PLAYWRIGHT=<playwright-core 폴더> node video/make.mjs [만들 파일] [--stills 폴더 [--from 초] [--to 초] [--every 프레임]]
// 진행은 늘 똑같이 되풀이되므로, 먼저 그림 없이 한 번 돌려 길이와 소리를 얻고 화면은 여러 프로세스가 구간을 나눠 찍는다.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { spawn, execFileSync } from 'node:child_process'
const root = new URL('..', import.meta.url).pathname, tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'shave-')), arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] }
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core')
const out = process.argv[2]?.startsWith('--') || !process.argv[2] ? root + 'video/bloodless-shave.mp4' : process.argv[2], stills = arg('--stills'), stop = +(arg('--to') || 999), start = +(arg('--from') || 0), every = +(arg('--every') || 15), part = arg('--part')?.split('-').map(Number), PARTS = 3, W = 1080, H = 1350, FPS = 60, LONG = 60

// ── 게임에 손잡이 달기 ──
let html = fs.readFileSync(root + 'dist/en.html', 'utf8')
const hook = (a, b, all) => { const n = html.split(a).length - 1; if (all ? !n : n !== 1) throw Error(`hook ${n}: ${a}`); html = html.replaceAll(a, () => b) }
hook('<script>const TEXT', `<script>window.__raf=null;window.requestAnimationFrame=f=>{window.__raf=f;return 1};window.__now=0;window.__ac=new OfflineAudioContext(2,48000*${LONG},48000);window.__cam=[0,0,1];window.__errs=[];window.__see=true;window.__rows=[544,0];window.__drew=true;window.__bcam=[0,2.6,4.6,0,1.2,-10,24]</script>\n<script>const TEXT`)
hook('(Date.now() & 0x7fffffff) | 1', '20261225')
hook('try { ac = new (window.AudioContext || window.webkitAudioContext)() } catch { return }', 'ac = window.__ac')
hook("if (ac && ac.state !== 'running') ac.resume()", ''); hook("if (!ac || ac.state !== 'running') return\n", 'if (!ac) return\n')
hook('ac.currentTime', 'window.__now', true); hook('s.connect(g).connect(master); s.start()', 's.connect(g).connect(master); s.start(window.__now)')
hook('Math.min(devicePixelRatio || 1, cap)', '2'); hook('slow = dt > .025 ? slow + 1 : Math.max(slow - 2, 0);', '')
hook('[tx, ty, tz] = shapeOf(over), k = first ? 1 : 1 - Math.exp(-dt * 6)', '[tx, ty, tz] = window.__cam, k = 1')
hook('hideRazor: over', 'hideRazor: window.__hide || over'); hook('function error(ev) {', 'function error(ev) { window.__errs.push(ev); return;')
hook('G.draw({ hud: h, y0: h[I.y0], y1: h[I.y1],', `if (window.__drew) { window.__rows = [544, 0]; window.__drew = false }
  window.__rows = [Math.min(window.__rows[0], h[I.y0]), Math.max(window.__rows[1], h[I.y1])]
  if (window.__see && (window.__drew = true)) G.draw({ hud: h, y0: window.__rows[0], y1: window.__rows[1],`)
// 볼링장은 영상 전용 카메라로 찍는다. [눈 x y z, 보는 곳 x y z, 화각의 절반]
hook('G.drawBowl({ hud: h, y0: h[I.y0], y1: h[I.y1],', `if (window.__drew) { window.__rows = [544, 0]; window.__drew = false }
    window.__rows = [Math.min(window.__rows[0], h[I.y0]), Math.max(window.__rows[1], h[I.y1])]
    if (window.__see && (window.__drew = true)) G.drawBowl({ hud: h, y0: window.__rows[0], y1: window.__rows[1],`)
hook('const fov = (tall ? 38 : 29) *', 'const fov = window.__bcam[6] *'); hook('const zdir = unit(sub(bcam.eye, bcam.to))', 'bcam.eye = window.__bcam.slice(0, 3); bcam.to = window.__bcam.slice(3, 6); const zdir = unit(sub(bcam.eye, bcam.to))')
hook('hookPreview, phase < .5 ? 1 : 0)', 'hookPreview, 0)')
hook('let first = true\n', `let first = true
window.__in = (x, y, h) => { mx = x; my = y; held = h; inside = true }
window.__sub = (dt, n, x0, y0) => { for (let i = 1; i <= n; i++) { const u = i / (n + 1); F(at.ray, 6).set(rayAt(x0 + (mx - x0) * u, y0 + (my - y0) * u)); e.sv_step(w, dt, at.ray, 6, held ? 1 : 0) } }
window.__g = { G, hud, bstate, e, w, wire, play, clear: () => tip }
`)
// 게임의 조명은 코 그림자가 윗입술에 검게 떨어져 덜 깎인 콧수염처럼 보인다. 영상에서만 빛을 낮춘다.
hook('normalize(vec3(-.55,.72,.80))', 'normalize(vec3(-.50,.26,.95))'); hook('unit([-.55, .72, .80])', 'unit([-.50, .26, .95])')
html = html.replace('</body>', () => fs.readFileSync(root + 'video/overlay.html', 'utf8') + '</body>')
fs.writeFileSync(tmp + '/page.html', html)

// ── 화면에 띄울 코드: 저장소의 소스를 그대로 잘라 온다 ──
const source = (file, from, n) => { const L = fs.readFileSync(root + 'game/' + file, 'utf8').split('\n'), i = L.findIndex(l => l.includes(from)); if (i < 0) throw Error(from); const cut = L.slice(i, i + n), pad = Math.min(...cut.filter(l => l.trim()).map(l => l.match(/^ */)[0].length)); return { file, lines: cut.map(l => l.slice(pad)) } }
const CODE = { razor: source('razor.blood', 'w.strain = tighten(', 7), cut: source('razor.blood', 'w.strain = tighten(', 5), mood: source('mood.blood', 'let gone = ', 4) }
const files = fs.readdirSync(root + 'game').filter(f => /^\w+\.blood$/.test(f) && f !== 'package.blood' && !f.includes('tests'))
const LINES = files.flatMap(f => fs.readFileSync(root + 'game/' + f, 'utf8').split('\n')).filter(l => l.trim() && !l.trim().startsWith('//')).length, KB = Math.round(fs.statSync(root + 'dist/game.wasm').size / 1024)
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const paint = s => esc(s).replace(/\b(let|if|return|fn|for|mut)\b/g, '<i class=k style="font-style:normal">$1</i>').replace(/\b(\d+\.\d+|\d+)\b/g, '<i class=n style="font-style:normal">$1</i>')
const LOGO = fs.readFileSync(root + 'video/blood.svg', 'utf8')

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
const page = await browser.newPage({ viewport: { width: W, height: H } }), errs = []
page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()))
await page.goto('file://' + tmp + '/page.html'); await page.waitForFunction('window.__raf && window.__g', { timeout: 20000 })
await page.evaluate(() => { document.body.classList.remove('intro'); __g.wire(); window.__clock = 1000; return Promise.all([...document.fonts].map(f => f.load())).then(() => 0) })
const cdp = await page.context().newCDPSession(page)
if (stills) fs.mkdirSync(stills, { recursive: true })
const ff = part ? spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', FPS + '', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '9', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] }) : null
const seen = n => part ? n >= part[0] && n < part[1] : !!stills && n % every === 0 && n >= start * FPS

// ── 한 프레임 ──
const ZONE = ['mustache', 'chin', 'cheek', 'cheek', 'neck', 'brow', 'brow', 'face', 'scalp', 'forehead', 'nose', 'ear'], FAIL = 'top:auto;bottom:70px;background:#b3211c;color:#fff;white-space:pre;line-height:1.4;'
const S = { n: 0, cam: [0, -.13, .98], say: null, chip: null, cap: null, code: null, toasts: [], tally: null, end: null, hide: false, loud: false, kick: null, hud: null, bcam: [0, 2.6, 4.6, 0, 1.2, -10, 24], bowl: null, nicks: [], mark: {} }
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }, mix = (a, b, t) => a + (b - a) * t
const depth = (x, y) => y > .15 ? -.12 + .88 * Math.sqrt(Math.max(1 - (x / .735) ** 2 - ((y - .315) / .77) ** 2, .02)) : .06 + .74 * Math.sqrt(Math.max(1 - (x / .72) ** 2 - ((y + .25) / .95) ** 2, .02))
async function shot(p, held, speed = 1) {
  const t = S.n / FPS; if (t >= stop || (part && S.n >= part[1])) throw 'stop'
  const see = seen(S.n), o = see ? overlay(t) : {}, k = S.kick ? S.kick.a * Math.exp(-(t - S.kick.t) * 11) : 0, cam = [S.cam[0] + k * Math.sin((t - (S.kick?.t || 0)) * 71), S.cam[1] + k * Math.cos((t - (S.kick?.t || 0)) * 83), S.cam[2]], bcam = S.bcam.map((v, i) => v + (i > 2 && i < 5 ? k * 6 * Math.sin((t - (S.kick?.t || 0)) * (59 + i * 6)) : 0))
  S.hud = await page.evaluate(([p, held, speed, cam, hide, t, o, see, bcam]) => {
    const { G, hud, bstate } = __g; window.__bcam = bcam; window.__see = see; window.__now = t; window.__cam = cam; window.__hide = hide; G.frame(innerWidth, innerHeight, ...cam)
    if (p) { const s = Math.sin(-hud[1]), c = Math.cos(-hud[1]), a = Math.sin(hud[0]), b = Math.cos(hud[0]), [X, Y, Z] = [p[0], p[1] + .95, p[2] + .12], y = Y * c - Z * s, z = Y * s + Z * c
      const n = p[3] ? G.project(p[0], p[1], 0) : G.project(X * b + z * a, y - .95, z * b - X * a - .12); window.__was = window.__at || [(n[0] * .5 + .5) * innerWidth, (.5 - n[1] * .5) * innerHeight]; window.__at = [(n[0] * .5 + .5) * innerWidth, (.5 - n[1] * .5) * innerHeight]; __in(...window.__at, held) }
    const dt = speed / 60, extra = Math.max(Math.ceil(dt / .04) - 1, 0); if (extra) __sub(dt / (extra + 1), extra, ...window.__was)
    window.__clock += dt / (extra + 1) * 1000; const f = window.__raf; window.__raf = null; f(window.__clock)
    for (const [k, v] of Object.entries(o)) { const e = document.getElementById(k); e.style.cssText = v.css; if (v.html !== undefined && e.__h !== v.html) { e.__h = v.html; e.innerHTML = v.html } }
    const errs = window.__errs.splice(0).map(ev => { const n = G.project(ev[3], ev[4], ev[5]); const Y = ev[4] + .95, a = Math.sin(hud[0]), b = Math.cos(hud[0]), s = Math.sin(-hud[1]), c = Math.cos(-hud[1]), x = ev[3] * b - (ev[5] + .12) * a, z = ev[3] * a + (ev[5] + .12) * b; return { head: [x, Y * c + z * s - .95, z * c - Y * s - .12], zone: ev[1], line: ev[2], x: (n[0] * .5 + .5) * innerWidth, y: (.5 - n[1] * .5) * innerHeight } })
    return { hud: Array.from(hud), errs, bowl: Array.from(bstate) }
  }, [p, held, speed, cam, S.hide, t, o, see, bcam])
  S.bowl = S.hud.bowl
  // 베인 순간마다 오류를 띄운다. 베이면 안 되는 장면에서 베이면 자막이 거짓말이 되므로 멈춘다.
  for (const e of S.hud.errs) { if (!S.loud) throw Error(`${t.toFixed(2)}초에 ${ZONE[e.zone]}을 베었다 (${cur.map(v => v.toFixed(2))}, 머리 ${e.head.map(v => v.toFixed(2))}, yaw ${S.hud.hud[0].toFixed(2)})`); S.nicks.push(e); S.mark.nick = t; S.kick = { t, a: .035 }; S.toasts.push({ html: `error: unexpected blood at ${ZONE[e.zone]}:${e.line}`, t }) }
  if (!see) { S.n++; return S.hud }
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 97, optimizeForSpeed: true })
  const buf = Buffer.from(data, 'base64')
  if (stills) { fs.writeFileSync(`${stills}/${String(S.n).padStart(5, '0')}.jpg`, buf) } else if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r))
  S.n++; return S.hud
}
const at = (x, y) => [x, y, depth(x, y)], flat = (x, y) => [x, y, 0, 1]
let cur = at(.75, -.5), cam = [...S.cam]
// sec 동안 a에서 b로. path(u)가 있으면 그 길을 따른다.
async function go(sec, to, { held = false, speed = 1, ease = true, path = null, camTo = null, each = null } = {}) {
  const from = [...cur], c0 = [...S.cam], n = Math.round(sec * FPS)
  for (let i = 1; i <= n; i++) { const u = i / n, e = ease ? smooth(0, 1, u) : u; if (camTo) S.cam = c0.map((v, k) => mix(v, camTo[k], smooth(0, 1, u)))
    cur = path ? path(u) : to ? at(mix(from[0], to[0], e), mix(from[1], to[1], e)) : cur; const h = await shot(cur, held, speed); if (each && each(h, u)) break }
}
// 얼굴 옆면까지 도는 자리. deg는 코에서 귀 쪽으로 돈 각도, 왼쪽 볼이 음수다.
const side = (deg, y) => { const k = Math.sqrt(Math.max(1 - ((y + .25) / .95) ** 2, .02)), a = deg * Math.PI / 180; return [.72 * k * Math.sin(a), y, .06 + .74 * k * Math.cos(a)] }
// 빨리 감기로 민다. [각도, 시작 높이, 끝 높이] 획을 차례로, 한 획에 세 프레임이다.
const rush = async (list, speed = 14) => { for (const [d, y0, y1, d1 = d] of list) { cur = side(d, y0); await go(.017, null, { speed: 10 }); await go(.034, null, { held: true, speed, path: u => side(mix(d, d1, u), mix(y0, y1, u)) }) } }
const strip = async (x, y0, y1, sec, o = {}) => { await go(o.lead ?? .22, at(x, y0)); await go(sec, at(x + (o.lean || 0), y1), { held: true, ease: false, ...o }) }
// 얼굴의 높이 Y가 화면의 세로 py에 오도록 zoom배로 잡는다.
const on = (Y, py, zoom, x = 0) => [x, 1 - 2 * py / H - (Y + .12 + .272 / zoom) * zoom / 1.65, zoom]
const sound = (id, gain, rate) => page.evaluate(a => __g.play(...a), [id, gain, rate])
const tool = id => page.evaluate(id => { __g.play(11, 1, 1 + id * .2); __g.e.sv_tool(__g.w, id) }, id), pose = (y, p) => page.evaluate(([y, p]) => __g.e.sv_pose(__g.w, y, p), [y, p]), call = (...a) => page.evaluate(([f, ...a]) => { __g.e[f](__g.w, ...a) }, a)
const time = () => S.n / FPS

// ── 글자와 코드 ──
const cue = (key, html, css = '') => { S[key] = html === null ? null : { html, css, t: time() }; (S.log ||= []).push([time(), key + ': ' + String(html).slice(0, 60).replace(/\n/g, ' ')]) }
function codeHTML(t) {
  const h = S.hud?.hud, c = CODE[S.code.html]; if (!h) return ''
  const lit = {}, note = {}; let state = 'running now'
  if (S.code.html !== 'mood') {
    const s = h[10], on = h[7] > 0, hit = S.mark.nick && t - S.mark.nick < 1.2
    note[0] = (hit ? 1 : s).toFixed(2); if (on || hit) lit[0] = `rgba(224,68,60,${.10 + .55 * smooth(.2, 1, hit ? 1 : s)})`
    if (on && h[12] > 1 && !hit) { lit[1] = 'rgba(216,166,87,.30)'; state = 'cutting hair' }
    note[3] = hit ? 'true' : on ? 'false' : ''; if (hit) { lit[3] = lit[4] = '#b3211c'; note[4] = 'blood!' }
  } else {
    const k = S.mark.brow, side = S.mark.side || 0, v = h[47 + side] ?? 1; note[0] = v.toFixed(2); state = side ? 'right eyebrow' : 'left eyebrow'
    if (v < .55) lit[0] = lit[1] = 'rgba(216,166,87,.26)'
    if (k && t - k < 1.25) { lit[2] = '#b3211c'; note[2] = 'gasp' } else if (k) { lit[3] = '#b3211c'; note[3] = 'glaring at you' }
  }
  return `<div class=file><span>${c.file.replace('.blood', '<b>.blood</b>')}</span><span>${state}</span></div>` + c.lines.map((l, i) => `<div class=row style="background:${lit[i] || 'none'}"><span>${paint(l)}</span><span style="${lit[i] ? 'color:#f4ecd8' : ''}">${note[i] || ''}</span></div>`).join('')
}
function overlay(t) {
  const o = {}, off = { css: 'opacity:0' }, pop = (c, d = .16) => { const u = smooth(0, d, t - c.t); return `opacity:${u};transform:translateY(${(1 - u) * 14}px);` }
  o.say = S.say ? { html: S.say.html, css: pop(S.say) + S.say.css } : off; o.chip = S.chip ? { html: S.chip.html, css: pop(S.chip) + S.chip.css } : off
  o.cap = S.cap ? { html: `<span>${S.cap.html}</span>`, css: pop(S.cap, .10) + S.cap.css } : off
  const rows = S.code ? CODE[S.code.html].lines.length : 0, tall = 90 + rows * 50 + 30
  o.code = S.code ? { html: codeHTML(t), css: `height:${tall}px;transform:translateY(${(1 - smooth(0, .35, t - S.code.t)) * tall}px)` } : off
  o.toast = S.toasts.length ? { html: S.toasts.map(a => `<p style="transform:scale(${(1 + .10 * Math.exp(-(t - a.t) * 14)).toFixed(4)})">${a.html}</p>`).join(''), css: '' } : off
  o.tally = S.tally ? { html: S.tally.html.map((r, i) => `<div style="opacity:${t - S.tally.t > .3 + i * .24 + (i === 4 ? .45 : 0) ? 1 : 0}">${r}</div>`).join(''), css: `transform:translateY(${(1 - smooth(0, .4, t - S.tally.t)) * 100}%)` } : off
  o.end = S.end ? { html: S.end.html, css: `opacity:${smooth(0, .25, t - S.end.t)}` } : off
  return o
}

// ── 각본 ──
const WIDE = [0, -.13, .98], CLOSE = [0, .50, 1.16]
// 눈썹 하나를 밀고, 반 넘게 사라진 순간 멈춘다.
async function brow(side, y0, y1, sec) {
  const s = side ? 1 : -1; S.mark.side = side; S.mark.brow = 0
  await go(sec, at(s * .06, y1), { held: true, ease: false, path: u => at(s * mix(.60, .06, u), mix(y0, y1, u)), each: h => { if (!S.mark.brow && h.hud[47 + side] < .55) S.mark.brow = time() } })
  if (!S.mark.brow) throw Error('눈썹이 남았다')
}
const CALM = .5 // 휴지는 게임 시간으로 9초면 떨어진다. 볼링장까지 붙어 있도록 거울 앞에서는 시간을 늦춘다.
// 볼링장에서 sec초. lens(u, 상태)가 카메라를, pace(상태)가 시간의 빠르기를 정한다.
async function lane(sec, lens, { pace = () => 1, each = null } = {}) {
  const n = Math.round(sec * FPS)
  for (let i = 1; i <= n; i++) { S.bcam = await lens(i / n, S.bowl); await shot(null, false, pace(S.bowl)); if (each && each(S.bowl, i / n)) break }
}
const lerp = (a, b, u) => a.map((v, i) => mix(v, b[i], u))
// 1-3 포켓으로 들어가 열 개를 모두 넘기는 투구 [선 자리, 세기, 각도, 회전]. 핀 앞에서는 느리게 돌려 부딪히는 순간을 보여 준다.
const THROW = [.6, .9, -.035, .9], PACE = b => b[17] !== 1 ? 1 : b[29] > -21.5 ? .8 : !b[41] || b[40] - b[41] < .30 ? .40 : 1.3
async function bowl() {
  // 13. 하나 더
  S.tally = null; S.cam = on(.02, 760, 1.12); cue('say', 'One more\nthing.'); await go(.72, null, { speed: CALM, camTo: on(.02, 760, 1.18) })
  const button = c => `</span><span class="btn${c}">Bowl with this head</span><span hidden>`; cue('cap', button(''), 'bottom:90px'); await go(.65, null, { speed: CALM, camTo: on(.02, 760, 1.22) })
  S.cap.html = button(' in'); await go(.10, null, { speed: CALM })
  // 14. 빨간 선으로만 그린 볼링장이 진짜 레인이 된다
  S.say = S.cap = null; await page.evaluate(() => document.getElementById('bowl').click()); await sound(15, .8, .6)
  const NEAR = [0, 1.75, 3.1, 0, .95, -1, 27], BACK = [0, 2.85, 5.6, 0, .30, -8, 27]
  await lane(1.65, u => lerp(NEAR, BACK, smooth(.1, 1, u)), { pace: b => b[24] > .97 ? .10 : .75 })
  cue('cap', 'Less hair, less drag.', 'bottom:70px'); await lane(.95, u => { call('sv_bowl_aim', smooth(.35, .9, u) * THROW[0], 0, 0); return lerp(BACK, [0, 2.8, 5.4, 0, .30, -8, 27], u) })
  // 15. 투구
  if (S.bowl[24] > 0 || S.bowl[37] < .5 || S.bowl[38] !== 2) throw Error('볼링장이 준비되지 않았다')
  S.cap = null; await call('sv_bowl_throw', ...THROW.slice(1)); await sound(11, .7, .7)
  cue('say', 'Blood trail:\nenabled.', 'color:#f4ecd8')
  const from = [...S.bcam]
  await lane(6, (u, b) => { const z = Math.min(b[29], 0), k = smooth(0, -7, z); return lerp(from, [b[27] * .3, 3.5, Math.max(z + 7.2, -14.6), b[27] * .3, .9, Math.max(z - 6, -26.5), 27], k) }, { pace: PACE, each: b => { if (b[29] < -17) S.say = null; if (b[41] && !S.mark.pins) { S.mark.pins = 1; S.kick = { t: time(), a: .05 } } return b[17] >= 2 } })
  if (S.bowl[25] !== 1 || !(S.bowl[37] > .5)) throw Error(`스트라이크가 아니다: ${S.bowl[39]}핀, 피 ${S.bowl[37]}`)
  cue('say', 'STRIKE.', 'color:#f4ecd8'); const c = [...S.bcam]; await lane(.90, u => lerp(c, [0, 3.4, -13.8, 0, 1.0, -26, 27], smooth(0, 1, u)))
  // 위에서 내려다본 현장 사진
  S.say = null; cue('cap', 'Lane 1 is now a crime scene.', 'bottom:70px'); await sound(11, .8, .8); S.kick = { t: time(), a: .02 }
  await lane(1.42, u => lerp([0, 6.8, -9.2, .1, 0, -12.2, 39], [0, 6.2, -9.4, .1, 0, -12.2, 39], u))
  S.say = S.cap = null
}
async function play() {
  // 1. 거품: 턱수염에서 산타로
  cue('say', 'I wrote a game\nin <b>Blood</b>.'); S.say.t = -1; await tool(1); cur = at(.52, -.42)
  await go(.25, at(.40, -.45)); const laps = 9
  await go(2.25, null, { held: true, speed: 4.4, camTo: [0, -.12, 1.03], path: u => { const v = u * laps, a = v % 2 < 1 ? v % 1 : 1 - v % 1; return at(mix(.60, -.60, a), mix(-.36, -1.04, u) + Math.sin(u * 60) * .05) } })
  // 2. 첫 획: 여기까지는 멀쩡하다
  await tool(0); cue('say', 'The goal:\nzero <b>blood</b>.'); cue('chip', 'assert w.nicked == 0')
  await strip(-.36, -.34, -.62, .80, { lead: .40, lean: -.02 }); await go(.25, at(.10, -.50))
  S.say = S.chip = null; cue('code', 'razor'); cue('cap', 'He trusts me.', 'bottom:500px')
  await strip(.36, -.34, -.62, .72, { lead: .35, lean: .02, camTo: CLOSE }); await strip(-.58, -.34, -.58, .72, { lead: .28 })
  // 3. 첫 눈썹
  cue('code', 'mood'); S.code.t -= .35; cue('cap', 'Just cleaning up the edges.', 'bottom:350px'); await go(.60, at(-.66, .12), { camTo: on(.10, 480, 1.30) }); await go(.75, at(-.60, .25), { camTo: on(.14, 480, 1.42) })
  await brow(0, .25, .31, .85); S.cap = null
  await go(.12, at(.25, -.20)); S.hide = true; await sound(5, .5, .5); S.cam = on(.10, 500, 1.95); S.kick = { t: time(), a: .02 }
  await go(.95, at(.9, -.3), { camTo: on(.10, 500, 2.02) })
  cue('cap', 'It’ll grow back.', 'bottom:350px'); await go(1.10, null, { camTo: on(.10, 500, 2.12) })
  // 4. 짝을 맞춘다
  S.cap = null; S.hide = false; S.cam = on(.14, 480, 1.42); S.mark.side = 1; S.mark.brow = 0; cur = at(.72, -.30); await go(.55, at(.70, -.10), { speed: 2 })
  cue('cap', 'Let me even it out.', 'bottom:350px'); await go(.90, at(.60, .25), { speed: 1.6, camTo: on(.14, 480, 1.55) })
  await brow(1, .25, .31, .80); S.cap = null
  await go(.12, at(-.25, -.20)); S.hide = true; S.code = null; await sound(5, .5, .42); S.cam = on(.14, 620, 2.30); S.kick = { t: time(), a: .03 }
  await go(.95, at(.9, -.3), { camTo: on(.14, 620, 2.42) }); cue('cap', 'Symmetry.', 'bottom:110px'); await go(1.05, null, { camTo: on(.14, 620, 2.55) })
  // 5. 나머지는 빨리 감기. 코밑, 구레나룻, 목은 깨끗이 밀고 턱과 양쪽 아래 볼의 수염은 남겨 둔다.
  S.cap = null; S.hide = false; S.cam = WIDE; cue('say', 'Moving on.')
  for (const s of [-1, 1]) { await pose(-s * .95, .05); await go(.10, null, { speed: 10 }); await rush([[104, -.84, .16], [90, -.84, .16], [70, -.36, .14], [52, -.36, .06]].map(([d, a, b]) => [d * s, a, b]), 22) }
  await pose(0, 0); await go(.05, null, { speed: 12 })
  for (const x of [-.33, .33]) for (const y of [.36, .29, .22]) { const k = Math.sign(x), a = u => at(k * mix(.10, .64, u), y - Math.max(u - .4, 0) * .16); cur = a(0); await go(.017, null, { speed: 12 }); await go(.034, null, { held: true, speed: 36, path: a }) }
  await pose(0, .74); await go(.07, null, { speed: 12 })
  for (const x of [-.48, -.30, -.12, .06, .24, .42]) { cur = flat(x, -1.16); await go(.034, null, { speed: 6 }); await go(.05, null, { held: true, speed: 22, path: u => flat(x, mix(-1.16, -.62, u)) }) }
  await pose(0, .62); await go(.05, null, { speed: 12 })
  for (const x of [-.36, -.24, -.10, .04, .18, .32, 0]) { cur = at(x, -.55); await go(.034, null, { speed: 8 }); await go(.05, null, { held: true, speed: 14, path: u => at(x, mix(-.55, -.35, u)) }) }
  // 6. 헹구면 거품에 숨어 있던 턱수염과 볼수염이 드러난다. 이제 마른 수염이라 날이 잘 걸린다.
  await tool(2); const wipe = (sec, laps, a, b, y0, y1) => go(sec, null, { held: true, speed: 4.6, path: u => { const v = u * laps, k = v % 2 < 1 ? v % 1 : 1 - v % 1; return side(mix(a, b, k), mix(y0, y1, u)) } })
  await pose(0, 0); cur = side(40, -.20); await go(.05, null, { speed: 6 }); await wipe(.24, 2, 48, -48, -.18, -.30); await pose(.75, 0); await wipe(.28, 4, -48, -104, -.26, -.92)
  await pose(-.75, 0); await wipe(.07, 1, 50, 96, -.30, -.30); await wipe(.28, 4, 96, 50, -.34, -.92); await pose(0, .32); await wipe(.52, 8, 62, -62, -.33, -1.12); await pose(0, 0)
  if (S.hud.hud[14] || S.hud.hud[42] > .01) throw Error('코밑이 덜 깎였다')
  // 7. 남은 수염을 점점 서둘러 왕복하며 밀다가 베인다. 베인 자리는 모두 그 순간 수염을 밀던 자리다.
  await tool(0); cue('say', 'Almost done.'); cue('code', 'cut'); await go(.45, at(.16, -.60), { speed: 1.5, camTo: on(.115, 360, 1.0) })
  // 길목 [걸리는 초, x나 각도, y]를 날을 떼지 않고 차례로 지난다. 줄을 바꿀 때도 떼지 않고 옆으로 미끄러지므로 거기서 잘 베인다.
  const hurry = async (put, ...stops) => {
    const was = S.nicks.length; S.loud = true
    for (let i = 1; i < stops.length && S.nicks.length === was; i++) { const [, a, y] = stops[i - 1], [sec, b, z] = stops[i]; await go(sec, null, { held: true, ease: false, path: u => put(mix(a, b, u), mix(y, z, u)), each: h => h.errs.length > 0 }) }
    if (S.nicks.length === was || S.nicks.at(-1).zone > 4) throw Error('수염 자리를 베지 않았다'); S.loud = false; S.say = null
  }
  const saw = (n, sec, a, b, y, z) => Array.from({ length: n }, (_, i) => [sec, i % 2 ? b : a, i % 2 ? z : y])
  await hurry(at, [0, .20, -.62], [.50, .18, -.95], [.26, .14, -.66], [.24, -.04, -.95], [.16, -.06, -.68], [.14, -.04, -.90], ...saw(8, .09, .42, -.28, -.74, -.70)); await go(.45, null, { speed: .7 })
  await pose(.55, 0); await go(.12, side(-88, -.80), { speed: 3 }); await rush([[-90, -.98, -.40], [-76, -1.0, -.70], [-62, -1.0, -.44]]); await go(.12, side(-40, -.56), { speed: 1.6 }); await hurry(side, [0, -40, -.56], [.24, -44, -.86], [.12, -58, -.62], ...saw(8, .09, -6, -74, -.57, -.57)); await go(.30, null, { speed: 1.4 })
  await pose(-.55, 0); await go(.12, side(88, -.80), { speed: 3 }); await rush([[90, -.98, -.40], [76, -1.0, -.50], [62, -.84, -.44]]); await go(.12, side(40, -.56), { speed: 1.6 }); await hurry(side, [0, 40, -.56], [.22, 34, -.76], [.12, 58, -.62], ...saw(8, .09, 6, 74, -.58, -.58)); await go(.30, null, { speed: 1.4 })
  await pose(0, .2); await go(.25, at(-.1, -.86), { speed: 2 }); await hurry(at, [0, -.1, -.86], [.2, -.1, -1.0], [.12, .2, -.92], ...saw(8, .085, -.34, .34, -.92, -.94)); await go(.24, null)
  // 8. 남은 털을 빨리 감기로 걷어 낸다. 베인 자리는 비켜 가고, 왼쪽 턱에 한 줌이 남는다.
  await pose(.60, .05); await rush([[-37, -1.0, -.56], [-78, -.80, -.16], [-64, -1.0, -.20], [-54, -.74, -.24], [-44, -1.0, -.24], [-26, -1.0, -.84]], 10)
  await pose(-.60, .05); await rush([[70, -1.0, -.84], [59, -1.0, -.86], [82, -.80, -.14], [68, -.90, -.16], [52, -1.0, -.24], [37, -1.04, -.70], [24, -1.0, -.84]], 10)
  await pose(0, .15); await rush([[21, -1.04, -.90], [8, -1.04, -.90], [-8, -1.04, -.66], [-20, -1.04, -.88]], 10)
  await pose(0, .74); for (const x of [-.42, -.24, .10, .24]) { cur = flat(x, -.95); await go(.017, null, { speed: 10 }); await go(.034, null, { held: true, speed: 10, path: u => flat(x, mix(-.95, -.52, u)) }) }
  await pose(0, 0)
  // 9. 여파
  S.hide = true; S.code = null; S.toasts = []; cue('chip', `blood failure: assert failed\n${S.hud.hud[14]} != 0`, FAIL); S.cam = on(-.30, 560, 1.42); S.kick = { t: time(), a: .02 }
  await go(.80, null, { speed: 2.4, camTo: on(-.30, 560, 1.48) }); cue('cap', 'Minor regression.', 'bottom:236px'); await go(.90, null, { speed: 2.4, camTo: on(-.32, 560, 1.55) })
  // 10. 휴지
  S.hide = false; S.chip = null; S.cam = on(-.40, 600, 1.20); cur = at(.75, -.70); cue('cap', 'Applying hotfix.', 'bottom:70px'); await go(.10, null)
  const slap = async (e, sec) => { const a = [...cur]; await go(sec, null, { path: u => a.map((v, k) => mix(v, e.head[k], smooth(0, 1, u))) }); await go(.05, null, { held: true }); S.kick = { t: time(), a: .012 }; await go(.08, null) }
  for (const e of [S.nicks[2], S.nicks[0], S.nicks[3], S.nicks[1]]) await slap(e, .16)
  // 11. 턱에 남은 한 줌을 밀다가 미끄러져 휴지 두 장까지 뜯어낸다
  await go(.12, at(.40, -1.0)); S.cap = null; await go(.25, at(-.22, -1.02), { camTo: on(-.62, 600, 1.75, .06) }); cue('cap', 'Missed a hair.', 'bottom:70px'); await go(.38, null)
  const [chin, left] = S.nicks.map(e => e.head); await go(.36, null, { held: true, ease: false, path: u => at(mix(-.22, left[0] + .06, smooth(.4, 1, u)), mix(-1.02, Math.max(left[1] + .12, -.48), u)) })
  await go(.12, at(-.24, -.76), { speed: 2 }); await go(.34, at(chin[0] + .16, chin[1] + .02), { held: true, ease: false })
  if (S.hud.hud[39] < 2) throw Error('휴지가 그대로 붙어 있다')
  if (S.hud.hud[42] > .0005 || S.hud.hud[13] > .005) throw Error('수염이 남았다')
  await go(.25, at(.70, -.80), { speed: 1.5 }); cue('cap', 'Hotfix reverted.', 'bottom:70px'); await go(.75, null, { speed: 2 }); for (const e of [S.nicks[0], S.nicks[1]]) await slap(e, .15); await go(.12, null)
  // 12. 거울. 조용히 다가간 다음 종이 울린다.
  S.cap = null; S.hide = true; await call('sv_finish'); S.cam = on(.05, 640, 1.30); await go(.80, at(.9, -.2), { speed: CALM, camTo: on(.08, 640, 1.62) })
  const h = S.hud.hud, brows = [47, 48].filter(k => h[k] >= .5).length; S.cam = on(.02, 400, .84)
  cue('tally', [`<span>Beard shaved</span><span>${Math.round((1 - h[13]) * 100)}%</span>`, `<span>Nicks</span><b>${h[14]}</b>`, `<span>Blood lost</span><b>${h[15].toFixed(2)} mL</b>`, `<span>Eyebrows left</span><b>${brows}</b>`, '<span>Tip</span><b>$0.00</b>'])
  await sound(9, 1, 1); await go(2.15, null, { speed: CALM, camTo: on(.02, 400, .87) })
  await bowl()
  // 16. 끝
  cue('end', `<div class=t>Bloodless Shave, written in</div>${LOGO}<p>${LINES.toLocaleString('en-US')} lines of Blood, ${KB} KB of wasm.</p><p>Every hair, every pin, every drop.<br>WebGL2 only draws it.</p><div class=url>ananjaemin.github.io/bloodless-shave</div>`); await go(2.3, null, { speed: 0 })
}
try { await play() } catch (e) { if (e !== 'stop') { console.error(e); process.exitCode = 1 } }
const total = S.n / FPS
if (part) { ff.stdin.end(); await new Promise(r => ff.on('close', r)) }
else console.log(S.log?.map(([t, s]) => t.toFixed(2) + ' ' + s).join('\n') || ''); console.log('길이', total.toFixed(2) + '초', '오류', errs.length, errs[0] || '', '베임', S.nicks.map(e => ZONE[e.zone] + ':' + e.line).join(' '), `Blood ${LINES}줄, wasm ${KB}KB`)
if (errs.length) process.exitCode = 1
if (!stills && !part && !process.exitCode) {
  const b64 = await page.evaluate(async total => { const b = await __ac.startRendering(), n = Math.round(total * 48000), d = new Float32Array(n * 2); for (let c = 0; c < 2; c++) { const x = b.getChannelData(Math.min(c, b.numberOfChannels - 1)); for (let i = 0; i < n; i++) d[i * 2 + c] = x[i] } const u = new Uint8Array(d.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }, total)
  fs.writeFileSync(tmp + '/a.f32', Buffer.from(b64, 'base64')); await browser.close()
  // 화면은 구간마다 따로 찍어 이어 붙인다.
  const cut = i => Math.round(S.n * i / PARTS), names = Array.from({ length: PARTS }, (_, i) => `${tmp}/v${i}.mp4`)
  await Promise.all(names.map((f, i) => new Promise((ok, no) => spawn(process.execPath, [new URL(import.meta.url).pathname, f, '--part', `${cut(i)}-${cut(i + 1)}`], { stdio: 'inherit' }).on('close', c => c ? no(Error(`구간 ${i} 실패`)) : ok()))))
  fs.writeFileSync(tmp + '/v.txt', names.map(f => `file '${f}'\n`).join(''))
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', tmp + '/v.txt', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', tmp + '/a.f32', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '17', '-maxrate', '5500k', '-bufsize', '11M', '-vf', 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p', '-color_range', 'tv', '-g', '120', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-af', 'loudnorm=I=-16:TP=-2.5:LRA=11,alimiter=limit=.7:level=0,afade=t=out:st=' + (total - .5) + ':d=0.5', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], { stdio: 'inherit' }); console.log(out)
}
await browser.close(); fs.rmSync(tmp, { recursive: true })
