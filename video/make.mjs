// X에 올릴 영상을 만든다. 게임(dist/en.html)을 한 프레임씩 진행시키며 1080x1350 60fps로 찍고, 소리는 게임의 Web Audio를 오프라인으로 합성한다.
//   PLAYWRIGHT=<playwright-core 폴더> node video/make.mjs [만들 파일] [--stills 폴더] [--to 초]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { spawn, execFileSync } from 'node:child_process'
const root = new URL('..', import.meta.url).pathname, tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'shave-')), arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] }
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core')
const out = process.argv[2]?.startsWith('--') || !process.argv[2] ? root + 'video/bloodless-shave.mp4' : process.argv[2], stills = arg('--stills'), stop = +(arg('--to') || 999), W = 1080, H = 1350, FPS = 60, LONG = 45

// ── 게임에 손잡이 달기 ──
let html = fs.readFileSync(root + 'dist/en.html', 'utf8')
const hook = (a, b, all) => { const n = html.split(a).length - 1; if (all ? !n : n !== 1) throw Error(`hook ${n}: ${a}`); html = html.replaceAll(a, () => b) }
hook('<script>const TEXT', `<script>window.__raf=null;window.requestAnimationFrame=f=>{window.__raf=f;return 1};window.__now=0;window.__ac=new OfflineAudioContext(2,48000*${LONG},48000);window.__cam=[0,0,1];window.__errs=[];window.__evs=[]</script>\n<script>const TEXT`)
hook('(Date.now() & 0x7fffffff) | 1', '20261225')
hook('try { ac = new (window.AudioContext || window.webkitAudioContext)() } catch { return }', 'ac = window.__ac')
hook("if (ac && ac.state !== 'running') ac.resume()", ''); hook("if (!ac || ac.state !== 'running') return\n", 'if (!ac) return\n')
hook('ac.currentTime', 'window.__now', true); hook('s.connect(g).connect(master); s.start()', 's.connect(g).connect(master); s.start(window.__now)')
hook('Math.min(devicePixelRatio || 1, cap)', '2'); hook('slow = dt > .025 ? slow + 1 : Math.max(slow - 2, 0);', '')
hook('[tx, ty, tz] = shapeOf(over), k = first ? 1 : 1 - Math.exp(-dt * 6)', '[tx, ty, tz] = window.__cam, k = 1')
hook('hideRazor: over', 'hideRazor: window.__hide || over'); hook('function error(ev) {', 'function error(ev) { window.__errs.push(ev); return;')
hook('let first = true\n', `let first = true
window.__in = (x, y, h) => { mx = x; my = y; held = h; inside = true }
window.__sub = (dt, n, x0, y0) => { for (let i = 1; i <= n; i++) { const u = i / (n + 1); F(at.ray, 6).set(rayAt(x0 + (mx - x0) * u, y0 + (my - y0) * u)); e.sv_step(w, dt, at.ray, 6, held ? 1 : 0) } }
window.__g = { G, hud, e, w, wire, play, clear: () => tip }
`)
html = html.replace('</body>', () => fs.readFileSync(root + 'video/overlay.html', 'utf8') + '</body>')
fs.writeFileSync(tmp + '/page.html', html)

// ── 화면에 띄울 코드: 저장소의 소스를 그대로 잘라 온다 ──
const source = (file, from, n) => { const L = fs.readFileSync(root + 'game/' + file, 'utf8').split('\n'), i = L.findIndex(l => l.includes(from)); if (i < 0) throw Error(from); const cut = L.slice(i, i + n), pad = Math.min(...cut.filter(l => l.trim()).map(l => l.match(/^ */)[0].length)); return { file, lines: cut.map(l => l.slice(pad)) } }
const CODE = { razor: source('razor.blood', 'w.strain = tighten(', 7), mood: source('mood.blood', 'let gone = ', 4) }
const files = fs.readdirSync(root + 'game').filter(f => /^\w+\.blood$/.test(f) && f !== 'package.blood' && !f.includes('tests'))
const LINES = files.flatMap(f => fs.readFileSync(root + 'game/' + f, 'utf8').split('\n')).filter(l => l.trim() && !l.trim().startsWith('//')).length, KB = Math.round(fs.statSync(root + 'dist/game.wasm').size / 1024)
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const paint = s => esc(s).replace(/\b(let|if|return|fn|for|mut)\b/g, '<i class=k style="font-style:normal">$1</i>').replace(/\b(\d+\.\d+|\d+)\b/g, '<i class=n style="font-style:normal">$1</i>')
const LOGO = fs.readFileSync(root + 'video/blood.svg', 'utf8')

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
const page = await browser.newPage({ viewport: { width: W, height: H } }), errs = []
page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()))
await page.goto('file://' + tmp + '/page.html'); await page.waitForFunction('window.__raf && window.__g', { timeout: 20000 })
await page.evaluate(() => { document.body.classList.remove('intro'); __g.wire(); window.__clock = 1000 })
const cdp = await page.context().newCDPSession(page)
if (stills) fs.mkdirSync(stills, { recursive: true })
const ff = stills ? null : spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', FPS + '', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '9', '-pix_fmt', 'yuv420p', tmp + '/v.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] })

// ── 한 프레임 ──
const S = { n: 0, cam: [0, .1, 1], say: null, chip: null, code: null, up: 0, toasts: [], toastEnd: 0, tally: 0, end: 0, hide: false, hud: null, mark: {} }
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }, mix = (a, b, t) => a + (b - a) * t
const depth = (x, y) => y > .15 ? -.12 + .88 * Math.sqrt(Math.max(1 - (x / .735) ** 2 - ((y - .315) / .77) ** 2, .02)) : .06 + .74 * Math.sqrt(Math.max(1 - (x / .72) ** 2 - ((y + .25) / .95) ** 2, .02))
async function shot(p, held, speed = 1) {
  const t = S.n / FPS; if (t >= stop) throw 'stop'
  const o = overlay(t)
  S.hud = await page.evaluate(([p, held, speed, cam, hide, t, o]) => {
    const { G, hud } = __g; window.__now = t; window.__cam = cam; window.__hide = hide; G.frame(innerWidth, innerHeight, ...cam)
    if (p) { const s = Math.sin(-hud[1]), c = Math.cos(-hud[1]), a = Math.sin(hud[0]), b = Math.cos(hud[0]), [X, Y, Z] = [p[0], p[1] + .95, p[2] + .12], y = Y * c - Z * s, z = Y * s + Z * c
      const n = p[3] ? G.project(p[0], p[1], 0) : G.project(X * b + z * a, y - .95, z * b - X * a - .12); window.__was = window.__at || [(n[0] * .5 + .5) * innerWidth, (.5 - n[1] * .5) * innerHeight]; window.__at = [(n[0] * .5 + .5) * innerWidth, (.5 - n[1] * .5) * innerHeight]; __in(...window.__at, held) }
    const dt = speed / 60, extra = Math.max(Math.ceil(dt / .04) - 1, 0); if (extra) __sub(dt / (extra + 1), extra, ...window.__was)
    window.__clock += dt / (extra + 1) * 1000; const f = window.__raf; window.__raf = null; f(window.__clock)
    for (const [k, v] of Object.entries(o)) { const e = document.getElementById(k); e.style.cssText = v.css; if (v.html !== undefined && e.__h !== v.html) { e.__h = v.html; e.innerHTML = v.html } }
    const errs = window.__errs.splice(0).map(ev => { const n = G.project(ev[3], ev[4], ev[5]); const Y = ev[4] + .95, a = Math.sin(hud[0]), b = Math.cos(hud[0]), s = Math.sin(-hud[1]), c = Math.cos(-hud[1]), x = ev[3] * b - (ev[5] + .12) * a, z = ev[3] * a + (ev[5] + .12) * b; return { head: [x, Y * c + z * s - .95, z * c - Y * s - .12], zone: ev[1], line: ev[2], x: (n[0] * .5 + .5) * innerWidth, y: (.5 - n[1] * .5) * innerHeight } })
    return { hud: Array.from(hud), errs }
  }, [p, held, speed, S.cam, S.hide, t, o])
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 97, optimizeForSpeed: true })
  const buf = Buffer.from(data, 'base64')
  if (stills) { if (S.n % 15 === 0) fs.writeFileSync(`${stills}/${String(S.n).padStart(5, '0')}.jpg`, buf) } else if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r))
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
const strip = async (x, y0, y1, sec, o = {}) => { await go(o.lead ?? .22, at(x, y0)); await go(sec, at(x + (o.lean || 0), y1), { held: true, ease: false, ...o }) }
const tool = id => page.evaluate(id => { __g.play(11, 1, 1 + id * .2); __g.e.sv_tool(__g.w, id) }, id), pose = (y, p) => page.evaluate(([y, p]) => __g.e.sv_pose(__g.w, y, p), [y, p]), call = f => page.evaluate(f => { __g.e[f](__g.w) }, f)
const time = () => S.n / FPS

// ── 글자와 코드 ──
const cue = (key, html, css = '') => { S[key] = html === null ? null : { html, css, t: time() } }
function codeHTML(t) {
  const h = S.hud?.hud, c = CODE[S.code.html]; if (!h) return ''
  const lit = {}, note = {}
  if (S.code.html === 'razor') {
    const s = h[10], on = h[7] > 0, cut = on && h[12] > 1, hit = S.mark.nick && (t - S.mark.nick < .30 || S.hide)
    note[0] = (hit ? 1 : s).toFixed(2); lit[0] = `rgba(224,68,60,${.10 + .55 * smooth(.2, 1, hit ? 1 : s)})`; if (!on && !hit) delete lit[0]
    if (cut && !hit) { lit[1] = 'rgba(216,166,87,.30)'; note[1] = 'cutting' }
    note[3] = hit ? 'true' : on ? 'false' : ''; if (hit) { lit[3] = '#b3211c'; lit[4] = '#b3211c'; note[4] = 'blood!' }
  } else { const k = S.mark.brow, v = h[47] ?? 1; note[0] = v.toFixed(2); if (v < .55 || k) { lit[0] = 'rgba(216,166,87,.26)' } if (k) { lit[1] = 'rgba(216,166,87,.26)'; if (t - k < 1.25) { lit[2] = '#b3211c'; note[2] = 'gasp' } else { lit[3] = '#b3211c'; note[3] = 'glaring at you' } } }
  return `<div class=file><span>${c.file.replace('.blood', '<b>.blood</b>')}</span><span>running now</span></div>` + c.lines.map((l, i) => `<div class=row style="background:${lit[i] || 'none'}"><span>${paint(l)}</span><span style="${lit[i] ? 'color:#f4ecd8' : ''}">${note[i] || ''}</span></div>`).join('')
}
function overlay(t) {
  const o = {}, off = { css: 'opacity:0' }, pop = (c, d = .16) => { const u = smooth(0, d, t - c.t); return `opacity:${u};transform:translateY(${(1 - u) * 14}px);` }
  o.say = S.say ? { html: S.say.html, css: pop(S.say) + S.say.css } : off; o.chip = S.chip ? { html: S.chip.html, css: pop(S.chip) + S.chip.css } : off
  const rows = S.code ? CODE[S.code.html].lines.length : 0, tall = 90 + rows * 50 + 30
  o.code = S.code ? { html: codeHTML(t), css: `height:${tall}px;transform:translateY(${(1 - smooth(0, .35, t - S.code.t)) * tall}px)` } : off
  o.toast = S.toasts.length ? { html: S.toasts.map(a => `<p style="transform:scale(${(1 + .10 * Math.exp(-(t - a.t) * 14)).toFixed(4)})">${a.html}</p>`).join(''), css: `opacity:${S.toastEnd ? 1 - smooth(0, .3, t - S.toastEnd) : 1}` } : off
  o.tally = S.tally ? { html: S.tally.html, css: `transform:translateY(${(1 - smooth(0, .4, t - S.tally.t)) * 100}%)` } : off
  o.end = S.end ? { html: S.end.html, css: `opacity:${smooth(0, .25, t - S.end.t)}` } : off
  return o
}

// ── 각본 ──
const ZONE = ['mustache', 'chin', 'cheek', 'cheek', 'neck', 'brow', 'brow', 'face', 'scalp', 'forehead', 'nose', 'ear'], CLOSE = [0, .50, 1.16]
async function play() {
  // 1. 거품: 턱수염에서 산타로
  S.cam = [0, -.13, .98]; cue('say', 'I wrote a game\nin <b>Blood</b>.'); S.say.t = -1; await tool(1); cur = at(.52, -.42)
  await go(.35, at(.40, -.45)); const laps = 9
  await go(2.75, null, { held: true, speed: 3.6, camTo: [0, -.12, 1.03], path: u => { const v = u * laps, a = v % 2 < 1 ? v % 1 : 1 - v % 1; return at(mix(.60, -.60, a), mix(-.36, -1.04, u) + Math.sin(u * 60) * .05) } })
  // 2. 첫 획
  await tool(0); cue('say', 'The goal:\nno <b>blood</b>.'); cue('chip', 'assert w.nicked == 0')
  await strip(-.36, -.40, -.86, .95, { lead: .40, lean: .05 }); await strip(-.14, -.66, -1.02, .85, { lead: .30 })
  // 3. 가까이, 코드와 함께
  S.say = S.chip = null; cue('code', 'razor')
  await go(.45, at(.10, -.62), { camTo: CLOSE }); await go(.90, at(.10, -1.02), { held: true, ease: false }); await strip(.32, -.44, -.94, .95, { lean: -.05 }); await strip(-.24, -.38, -.56, .50); await strip(.24, -.38, -.56, .50)
  // 4. 눈썹
  cue('code', 'mood'); S.code.t -= .35; await go(.75, at(-.62, .20), { camTo: [0, .20, 1.16] }); await go(.55, at(-.56, .27)); 
  await go(1.05, at(-.10, .33), { held: true, ease: false, each: h => { if (!S.mark.brow && h.hud[47] < .55) S.mark.brow = time() } })
  await go(.30, at(.62, -.10), { each: h => { if (!S.mark.brow && h.hud[47] < .55) S.mark.brow = time() } }); await go(1.95, at(.66, -.30), { camTo: [0, .16, 1.24] })
  // 5. 나머지는 빨리 감기
  S.code = null; await go(.35, at(.5, -.3), { camTo: [0, .02, 1.02] })
  const lanes = [[0, 0, [-.52, -.34, -.16, .02, .20, .38, .54], -.02, -1.10], [.95, .05, [-.44, -.28, -.12, .04, .20, .36, .50], .12, -1.10], [-.95, .05, [.44, .28, .12, -.04, -.20, -.36, -.50], .12, -1.10], [0, .74, [-.62, -.48, -.33, -.18, -.03, .12, .27, .42, .57], -.22, -1.16], [.55, .50, [-.42, -.26, -.10], -.45, -1.14], [-.55, .50, [.42, .26, .10], -.45, -1.14]]
  for (const [y, p, xs, a, b] of lanes) { await pose(y, p); await go(.07, null, { speed: 6 }); for (const x of xs) { cur = flat(x, a); await go(.034, null, { speed: 5 }); await go(.084, null, { held: true, speed: 9, path: u => flat(x, mix(a, b, u)) }) } }
  // 6. 헹구기
  await pose(0, 0); await tool(2); cur = at(.55, -.40); await go(.20, null, { speed: 3 })
  await go(1.35, null, { held: true, speed: 3.4, path: u => { const v = u * 8, k = v % 2 < 1 ? v % 1 : 1 - v % 1; return at(mix(.62, -.62, k), mix(-.24, -1.06, u)) } })
  // 7. 마지막 순간에 미끄러진다
  await tool(0); cue('say', 'Almost done.'); cur = at(.72, -.55); await go(.75, at(.30, -.66), { camTo: [0, -.13, .98] }); await go(.55, at(.16, -.72), { held: true })
  S.say = null; cue('code', 'razor'); await go(.35, at(.05, -.74), { camTo: [0, .235, .94] })
  for (const [cx, cy, sx, sy] of [[.02, -.74, .34, .05], [.42, -.42, .16, .22], [-.10, .74, .34, .10]]) {
    let hit = null; if (S.toasts.length) await go(.15, at(cx, cy)); for (let k = 0; k < 16 && !hit; k++) { const l = k % 2 ? 1 : -1; await go(k ? .085 : .16, at(cx + l * sx, cy + (k % 3 - 1) * sy), { held: true, ease: false, each: h => { if (h.errs.length) { hit = h.errs[0]; return true } } }) }
    if (!hit) throw Error('베이지 않았다'); S.mark.nick = time(); (S.mark.at ||= []).push(hit); S.toasts.push({ html: `error: unexpected blood at ${ZONE[hit.zone]}:${hit.line}`, t: time() }); await go(S.toasts.length === 1 ? .50 : .30, null, { speed: S.toasts.length === 1 ? .35 : .8 })
  }
  S.hide = true; await go(1.0, at(.9, .2), { speed: 1.6 }); S.toastEnd = time(); S.code = null; await go(2.3, null, { speed: 2.7, camTo: [0, .0, 1.22] })
  // 8. 휴지
  S.hide = false; S.toasts = []; cue('chip', 'blood failure: assert failed\n3 != 0', 'background:#b3211c;color:#fff;top:58px;white-space:pre;line-height:1.4;'); const cam8 = [0, -.10, .98]
  for (const e of S.mark.at) { const a = [...cur]; await go(.22, null, { path: u => a.map((v, k) => mix(v, e.head[k], smooth(0, 1, u))), camTo: cam8 }); await go(.07, null, { held: true }); await go(.16, null) }
  // 9. 결과
  S.hide = true; await call('sv_finish'); await go(.5, at(.9, -.2)); const h = S.hud.hud; S.chip = null
  cue('tally', `<div><span>Beard shaved</span><span>${Math.round((1 - h[13]) * 100)}%</span></div><div><span>Nicks</span><b>${h[14]}</b></div><div><span>Blood lost</span><b>${h[15].toFixed(2)} mL</b></div><div><span>Eyebrows left</span><b>1</b></div>`)
  await page.evaluate(() => __g.play(9)); await go(2.6, null, { camTo: [0, .245, .97] })
  // 10. 끝
  cue('end', `<div class=t>Bloodless Shave, written in</div>${LOGO}<p>${LINES.toLocaleString('en-US')} lines of Blood, ${KB} KB of wasm.</p><p>Every hair, every sound, every drop.<br>WebGL2 only draws it.</p>`); await go(3.0, null)
}
try { await play() } catch (e) { if (e !== 'stop') { console.error(e); process.exitCode = 1 } }
const total = S.n / FPS; console.log('길이', total.toFixed(2) + '초', '오류', errs.length, errs[0] || '', S.mark, `Blood ${LINES}줄, wasm ${KB}KB`)
if (!stills) {
  ff.stdin.end(); await new Promise(r => ff.on('close', r))
  const b64 = await page.evaluate(async total => { const b = await __ac.startRendering(), n = Math.round(total * 48000), d = new Float32Array(n * 2); for (let c = 0; c < 2; c++) { const x = b.getChannelData(Math.min(c, b.numberOfChannels - 1)); for (let i = 0; i < n; i++) d[i * 2 + c] = x[i] } const u = new Uint8Array(d.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }, total)
  fs.writeFileSync(tmp + '/a.f32', Buffer.from(b64, 'base64'))
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp + '/v.mp4', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', tmp + '/a.f32', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '17', '-maxrate', '16M', '-bufsize', '24M', '-vf', 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p', '-color_range', 'tv', '-g', '120', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-af', 'loudnorm=I=-16:TP=-2.5:LRA=11,afade=t=out:st=' + (total - .5) + ':d=0.5', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], { stdio: 'inherit' }); console.log(out)
}
await browser.close(); fs.rmSync(tmp, { recursive: true })
