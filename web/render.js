// Blood가 만든 메시와 목록을 WebGL2로 그린다.
function makeRenderer(gl, blood) {
  const program = (vs, fs) => {
    const p = gl.createProgram()
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    const u = {}
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n) }
    return { p, u }
  }
  const P = {
    head: program(HEAD_VS, HEAD_FS), eye: program(EYE_VS, EYE_FS), hair: program(HAIR_VS, HAIR_FS), razor: program(RAZOR_VS, RAZOR_FS),
    cape: program(CAPE_VS, CAPE_FS), blob: program(BLOB_VS, BLOB_FS), wood: program(WOOD_VS, WOOD_FS), copy: program(WOOD_VS, COPY_FS),
    foam: program(FOAM_VS, FOAM_FS), brush: program(RAZOR_VS, BRUSH_FS), towel: program(RAZOR_VS, TOWEL_FS), foamZ: program(FOAM_VS, FOAM_Z),
    headZ: program(HEAD_VS, DEPTH_FS), hairZ: program(HAIR_VS, DEPTH_FS), razorZ: program(RAZOR_VS, DEPTH_FS), blobZ: program(BLOB_VS, DEPTH_FS),
    pin: program(PIN_VS, PIN_FS), pinZ: program(PIN_VS, DEPTH_FS), alley: program(ALLEY_VS, ALLEY_FS),
  }
  const attr = (loc, n, stride, off, div = 0) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(loc, div) }
  const mesh = id => {
    const { vs, tris } = blood.mesh(id), vao = gl.createVertexArray(); gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, vs, gl.STATIC_DRAW)
    attr(0, 3, 40, 0); attr(1, 3, 40, 12); attr(2, 4, 40, 24)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tris, gl.STATIC_DRAW)
    return { vao, n: tris.length }
  }
  const head = mesh(0), razor = mesh(1), ball = mesh(2), cape = mesh(3), brush = mesh(5), towel = mesh(6), pin = mesh(7)

  // 볼링 핀 10개 인스턴스 행렬 버퍼
  const pinBuf = gl.createBuffer()
  gl.bindVertexArray(pin.vao); gl.bindBuffer(gl.ARRAY_BUFFER, pinBuf); gl.bufferData(gl.ARRAY_BUFFER, 10 * 64, gl.DYNAMIC_DRAW)
  for (let i = 0; i < 4; i++) attr(3 + i, 4, 64, i * 16, 1)

  // 볼링장 정적 메시 (레인, 거터, 연석, 벽, 천장, 피트/후드)
  const alley = (() => {
    const V = [], T = []
    const quad = (a, b, c, d, n, part) => {
      const i = V.length / 10
      for (const p of [a, b, c, d]) V.push(p[0], p[1], p[2], n[0], n[1], n[2], 1, part, 0, 0)
      T.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    const z0 = 10, z1 = -32.2, z2 = -34.2, L = 3.85, G = 5.10, C = 6.2, W = 6.4, H = 10.2
    // 나무 레인 (part 0)
    quad([-L, 0, z0], [L, 0, z0], [L, 0, z1], [-L, 0, z1], [0, 1, 0], 0)
    // 양쪽 거터 바닥 & 옆면 (part 1)
    for (const s of [-1, 1]) {
      const x0 = s * L, x1 = s * G, x2 = s * C
      quad([x0, -.38, z0], [x1, -.38, z0], [x1, -.38, z1], [x0, -.38, z1], [0, 1, 0], 1)
      quad([x0, 0, z0], [x0, -.38, z0], [x0, -.38, z1], [x0, 0, z1], [s, 0, 0], 1)
      quad([x1, -.38, z0], [x1, .30, z0], [x1, .30, z1], [x1, -.38, z1], [-s, 0, 0], 1)
      quad([x1, .30, z0], [x2, .30, z0], [x2, .30, z1], [x1, .30, z1], [0, 1, 0], 1)
    }
    // 양쪽 벽 & 천장 (part 2)
    quad([-W, 0, z0], [-W, 0, z2], [-W, H, z2], [-W, H, z0], [1, 0, 0], 2)
    quad([W, 0, z2], [W, 0, z0], [W, H, z0], [W, H, z2], [-1, 0, 0], 2)
    quad([-W, H, z0], [W, H, z0], [W, H, z2], [-W, H, z2], [0, -1, 0], 2)
    // 피트 바닥, 뒤벽, 핀세터 후드 (part 3)
    quad([-W, -2.2, z1], [W, -2.2, z1], [W, -2.2, z2], [-W, -2.2, z2], [0, 1, 0], 3)
    quad([-W, -2.2, z2], [W, -2.2, z2], [W, H, z2], [-W, H, z2], [0, 0, 1], 3)
    quad([-W, 4.6, -31.8], [W, 4.6, -31.8], [W, H, -31.8], [-W, H, -31.8], [0, 0, 1], 3)
    quad([-W, 4.6, -31.8], [W, 4.6, -31.8], [W, 4.6, z2], [-W, 4.6, z2], [0, -1, 0], 3)
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW)
    attr(0, 3, 40, 0); attr(1, 3, 40, 12); attr(2, 4, 40, 24)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(T), gl.STATIC_DRAW)
    return { vao, n: T.length }
  })()

  // 수염: 뿌리는 고정, 휘어짐과 길이는 매 프레임
  const bendBuf = gl.createBuffer(), bitBuf = gl.createBuffer(), blobBuf = gl.createBuffer()
  const beard = gl.createVertexArray(); gl.bindVertexArray(beard)
  const strands = blood.strands(); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, strands, gl.STATIC_DRAW)
  attr(0, 4, 32, 0, 1); attr(1, 4, 32, 16, 1); const HAIRS = strands.length / 8
  gl.bindBuffer(gl.ARRAY_BUFFER, bendBuf); gl.bufferData(gl.ARRAY_BUFFER, HAIRS * 16, gl.DYNAMIC_DRAW); attr(2, 4, 16, 0, 1)
  const loose = gl.createVertexArray(); gl.bindVertexArray(loose)
  gl.bindBuffer(gl.ARRAY_BUFFER, bitBuf); gl.bufferData(gl.ARRAY_BUFFER, 5000 * 32, gl.DYNAMIC_DRAW)
  attr(0, 4, 32, 0, 1); attr(1, 4, 32, 16, 1); attr(2, 4, 32, 16, 1)
  gl.bindVertexArray(ball.vao); gl.bindBuffer(gl.ARRAY_BUFFER, blobBuf); gl.bufferData(gl.ARRAY_BUFFER, 96 * 48, gl.DYNAMIC_DRAW)
  attr(3, 4, 48, 0, 1); attr(4, 4, 48, 16, 1); attr(5, 4, 48, 32, 1)
  const flat = gl.createVertexArray(); gl.bindVertexArray(flat); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  for (const k of ['wood', 'copy']) { const l = gl.getAttribLocation(P[k].p, 'q'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0) }

  const tex = (unit, make) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); make(); return t }
  tex(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 832, 544, 0, gl.RGBA, gl.UNSIGNED_BYTE, null))
  // 거품 껍질: 320x200 격자. 뼈대는 3번 텍스처에 한 번만 올린다.
  tex(3, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 320, 200, 0, gl.RGBA, gl.FLOAT, blood.shell()); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST) })
  const foam = { vao: gl.createVertexArray(), n: 319 * 199 * 6 }; {
    const t = new Uint32Array(foam.n); let k = 0
    for (let y = 0; y < 199; y++) for (let x = 0; x < 319; x++) { const a = y * 320 + x; t[k++] = a; t[k++] = a + 1; t[k++] = a + 320; t[k++] = a + 1; t[k++] = a + 321; t[k++] = a + 320 }
    gl.bindVertexArray(foam.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, t, gl.STATIC_DRAW); gl.bindVertexArray(null)
  }
  const SH = 2048
  const depth = tex(1, () => { gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL) })
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE)
  let wood = null; const woodFbo = gl.createFramebuffer()

  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o }
  const look = (e, z, up = [0, 1, 0]) => { const x = unit(cross(up, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]) }
  const KEY = unit([-.55, .72, .80]), mid = [0, -.35, .1], from = mid.map((x, i) => x + KEY[i] * 4), R = 1.95
  const light = mul(new Float32Array([1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -1 / 3, 0, 0, 0, -4 / 3, 1]), look(from, KEY))
  const cam = { eye: [0, 0, 6], view: light, tan: Math.tan(12 * Math.PI / 180), aspect: 1, dx: 0, dy: 0 }

  // 얼굴이 화면에 꽉 차되 잘리지 않게 거리를 정한다. dx, dy는 화면 중심을 옮기는 양(-1..1).
  function frame(w, h, dx, dy, zoom) {
    const a = w / h, d = Math.max(3.30 / (2 * cam.tan), 2.30 / (2 * cam.tan * a)) / zoom + .6, n = .5, f = 30, t = cam.tan
    Object.assign(cam, { aspect: a, dx, dy, eye: [0, -.12, d] })
    const proj = new Float32Array([1 / (t * a), 0, 0, 0, 0, 1 / t, 0, 0, -dx, -dy, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0])
    cam.view = mul(proj, look(cam.eye, unit([0, .035, 1])))
  }
  const ray = (nx, ny) => { const z = unit([0, .035, 1]), x = unit(cross([0, 1, 0], z)), y = cross(z, x), a = (nx - cam.dx) * cam.tan * cam.aspect, b = (ny - cam.dy) * cam.tan; return [...cam.eye, ...unit([0, 1, 2].map(i => x[i] * a + y[i] * b - z[i]))] }
  const project = (x, y, z) => { const m = cam.view, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w] }

  function paintWood(w, h) {
    if (wood) gl.deleteTexture(wood)
    const W = Math.ceil(w / 2), HH = Math.ceil(h / 2)
    wood = tex(2, () => gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, HH))
    gl.bindFramebuffer(gl.FRAMEBUFFER, woodFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, wood, 0)
    gl.viewport(0, 0, W, HH); gl.disable(gl.DEPTH_TEST); gl.useProgram(P.wood.p); gl.uniform1f(P.wood.u.uAspect, w / h); gl.bindVertexArray(flat); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  const EYE = [.308, .115, .535] // game/head.blood의 eye_at과 같다
  const ID4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  const bcam = { eye: [0, 3.6, 6.4], to: [0, 1.0, -13], view: ID4 }
  function useCommon(pr, view, eye, hud, time, lt, model, bowl, bowlM, wire) {
    const { p, u } = pr; gl.useProgram(p)
    gl.uniformMatrix4fv(u.uView, false, view); if (u.uEye) gl.uniform3fv(u.uEye, eye)
    if (u.uPose) gl.uniform2f(u.uPose, hud[0], hud[1]); if (u.uAt) gl.uniform3f(u.uAt, hud[18], hud[19], hud[20]); if (u.uTug) gl.uniform3f(u.uTug, hud[21], hud[22], hud[23])
    if (u.uPress) gl.uniform1f(u.uPress, 1 - Math.min(hud[49] / .11, 1)); if (u.uWince) gl.uniform1f(u.uWince, hud[3]); if (u.uTime) gl.uniform1f(u.uTime, time)
    if (u.uSkin) gl.uniform1i(u.uSkin, 0); if (u.uShell) gl.uniform1i(u.uShell, 3); if (u.uShadow) gl.uniform1i(u.uShadow, 1); if (u.uLight) gl.uniformMatrix4fv(u.uLight, false, lt)
    if (u.uModel) gl.uniformMatrix4fv(u.uModel, false, model); if (u.uBlink) gl.uniform1f(u.uBlink, hud[2]); if (u.uLook) gl.uniform3f(u.uLook, hud[4], hud[5], hud[6]); if (u.uFace) gl.uniform1fv(u.uFace, hud.subarray(64, 76))
    if (u.uBowl) gl.uniform1f(u.uBowl, bowl); if (u.uBowlM) gl.uniformMatrix4fv(u.uBowlM, false, bowlM); if (u.uWire) gl.uniform1f(u.uWire, wire)
    return u
  }
  const solid = m => { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0) }

  function draw(H, time) {
    const { hud, y0, y1, skin, bends, bits, nbits, blobs, nblobs, stains } = H
    if (y1 > y0) { gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, 832, y1 - y0, gl.RGBA, gl.UNSIGNED_BYTE, skin, y0 * 3328) }
    gl.bindBuffer(gl.ARRAY_BUFFER, bendBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bends)
    if (nbits) { gl.bindBuffer(gl.ARRAY_BUFFER, bitBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bits, 0, nbits * 8) }
    if (nblobs) { gl.bindBuffer(gl.ARRAY_BUFFER, blobBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, blobs, 0, nblobs * 12) }
    const v3 = i => [hud[i], hud[i + 1], hud[i + 2]], at = v3(24), ax = v3(27), n = v3(30), hd = v3(33)
    const model = new Float32Array([...ax, 0, ...n, 0, ...hd, 0, ...at, 1])
    const use = (pr, view, eye) => useCommon(pr, view, eye, hud, time, light, model, 0, ID4, 0)
    const hair = (pr, view, eye, fat) => {
      const u = use(pr, view, eye); gl.uniform1f(u.uFat, fat); gl.uniform1f(u.uFree, 0); gl.bindVertexArray(beard); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 14, HAIRS)
      if (nbits) { gl.uniform1f(u.uFree, 1); gl.bindVertexArray(loose); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 14, nbits) }
    }
    const beads = (pr, view, eye) => { if (!nblobs) return; use(pr, view, eye); gl.bindVertexArray(ball.vao); gl.drawElementsInstanced(gl.TRIANGLES, ball.n, gl.UNSIGNED_INT, 0, nblobs) }
    const showRazor = !H.hideRazor, held = [[P.razor, razor], [P.brush, brush], [P.towel, towel]][hud[59]]

    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2)
    use(P.headZ, light, from); solid(head); hair(P.hairZ, light, from, 1.25); if (H.foamy) { use(P.foamZ, light, from); solid(foam) } if (showRazor) { use(P.razorZ, light, from); solid(held[1]) } beads(P.blobZ, light, from)
    gl.disable(gl.POLYGON_OFFSET_FILL)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.DEPTH_TEST); gl.useProgram(P.copy.p); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, wood); gl.uniform1i(P.copy.u.uTex, 2); gl.bindVertexArray(flat); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST)
    use(P.head, cam.view, cam.eye); solid(head)
    const e = use(P.eye, cam.view, cam.eye); for (const s of [-1, 1]) { gl.uniform3f(e.uBall, EYE[0] * s, EYE[1], EYE[2]); solid(ball) }
    const c = use(P.cape, cam.view, cam.eye); gl.uniform3fv(c.uStain, stains); solid(cape)
    hair(P.hair, cam.view, cam.eye, 1)
    if (H.foamy) { use(P.foam, cam.view, cam.eye); solid(foam) }
    if (showRazor) { use(held[0], cam.view, cam.eye); solid(held[1]) }
    beads(P.blob, cam.view, cam.eye)
  }

  function drawBowl(B, time, dt) {
    const { hud, y0, y1, skin, bends, blobs, nblobs, foamy, state, pins, tracks, w, h, snapCam } = B
    if (y1 > y0) { gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, 832, y1 - y0, gl.RGBA, gl.UNSIGNED_BYTE, skin, y0 * 3328) }
    gl.bindBuffer(gl.ARRAY_BUFFER, bendBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bends)
    if (nblobs) { gl.bindBuffer(gl.ARRAY_BUFFER, blobBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, blobs, 0, nblobs * 12) }
    gl.bindBuffer(gl.ARRAY_BUFFER, pinBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pins)

    const phase = state[17], wire = state[24], bx = state[27], by = state[28], bz = state[29]
    const tall = w < h, aspect = w / Math.max(h, 1)
    const fov = (tall ? 38 : 29) * Math.PI / 180, t = Math.tan(fov)
    // 카메라 추적: 조준 때는 머리 뒤에서, 구를 때는 뒤따라가며 핀덱 앞에서 멈춘다.
    let ex, ey, ez, tx, ty, tz
    if (phase < .5) {
      ex = bx * .38; ey = tall ? 3.9 : 3.55; ez = tall ? 7.6 : 7.35
      tx = bx * .22; ty = tall ? 1.05 : 0.78; tz = -15.0
    } else if (phase < 1.5) {
      const p = Math.min(Math.max(-bz / 26, 0), 1)
      ex = bx * .35; ey = 3.45 - p * .45 + (tall ? .4 : 0); ez = Math.max(bz + (tall ? 8.2 : 6.8), tall ? -13.5 : -15.2)
      tx = bx * .22 * (1 - p * .5); ty = 1.0; tz = Math.min(bz - 9.0, -25.8)
    } else {
      ex = bx * .18; ey = tall ? 3.8 : 3.25; ez = tall ? -13.0 : -15.0
      tx = 0; ty = 1.05; tz = -26.8
    }
    const k = snapCam ? 1 : 1 - Math.exp(-dt * 7.5)
    bcam.eye = bcam.eye.map((v, i) => v + ([ex, ey, ez][i] - v) * k)
    bcam.to = bcam.to.map((v, i) => v + ([tx, ty, tz][i] - v) * k)
    const n = .4, f = 90
    const proj = new Float32Array([1 / (t * aspect), 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0])
    const zdir = unit(sub(bcam.eye, bcam.to))
    bcam.view = mul(proj, look(bcam.eye, zdir))

    // 볼링장 그림자 조명 (머리+핀 구역을 따라감)
    const BKEY = unit([-.28, .86, .42])
    const focusZ = Math.max(-27.5, Math.min(-7.0, bz - 5.0))
    const lfrom = [0 + BKEY[0] * 18, 1.0 + BKEY[1] * 18, focusZ + BKEY[2] * 18]
    const SR = 15.0
    const blight = mul(new Float32Array([1 / SR, 0, 0, 0, 0, 1 / SR, 0, 0, 0, 0, -1 / 22, 0, 0, 0, -18 / 22, 1]), look(lfrom, BKEY))

    const ballM = state.subarray(0, 16)
    const use = (pr, view, eye) => useCommon(pr, view, eye, hud, time, blight, ID4, 1, ballM, wire)
    const hair = (pr, view, eye, fat) => {
      const u = use(pr, view, eye); gl.uniform1f(u.uFat, fat); gl.uniform1f(u.uFree, 0); gl.bindVertexArray(beard); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 14, HAIRS)
    }
    const beads = (pr, view, eye) => { if (!nblobs) return; use(pr, view, eye); gl.bindVertexArray(ball.vao); gl.drawElementsInstanced(gl.TRIANGLES, ball.n, gl.UNSIGNED_INT, 0, nblobs) }
    const drawPins = (pr, view, eye) => { use(pr, view, eye); gl.bindVertexArray(pin.vao); gl.drawElementsInstanced(gl.TRIANGLES, pin.n, gl.UNSIGNED_INT, 0, 10) }

    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2)
    use(P.headZ, blight, lfrom); solid(head); hair(P.hairZ, blight, lfrom, 1.25); if (foamy) { use(P.foamZ, blight, lfrom); solid(foam) } beads(P.blobZ, blight, lfrom); drawPins(P.pinZ, blight, lfrom)
    gl.disable(gl.POLYGON_OFFSET_FILL)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clearColor(.02, .02, .025, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const au = use(P.alley, bcam.view, bcam.eye)
    gl.uniform4fv(au.uTracks, tracks)
    const grip = 1 - state[36] * .72
    const hookPreview = (state[35] * 1.1 + state[33] * .8) * grip
    gl.uniform4f(au.uAim, state[31], state[32], hookPreview, phase < .5 ? 1 : 0)
    gl.uniform3f(au.uBall, bx, by, bz)
    solid(alley)
    drawPins(P.pin, bcam.view, bcam.eye)
    use(P.head, bcam.view, bcam.eye); solid(head)
    const e = use(P.eye, bcam.view, bcam.eye); for (const s of [-1, 1]) { gl.uniform3f(e.uBall, EYE[0] * s, EYE[1], EYE[2]); solid(ball) }
    hair(P.hair, bcam.view, bcam.eye, 1)
    if (foamy) { use(P.foam, bcam.view, bcam.eye); solid(foam) }
    beads(P.blob, bcam.view, bcam.eye)
  }
  return { frame, ray, project, paintWood, draw, drawBowl }
}
