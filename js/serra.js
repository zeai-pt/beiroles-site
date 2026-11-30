/*
 * A serra ao entardecer: uma cena 3D feita à mão em WebGL2, sem bibliotecas.
 * Montanhas geradas por ruído, luzes das aldeias, pirilampos e um céu com estrelas.
 * Pausa quando sai do ecrã, respeita "reduzir movimento" e mostra um fundo
 * em CSS se o navegador não tiver WebGL2.
 */
(function () {
  "use strict";

  const canvas = document.getElementById("serra");
  if (!canvas) return;

  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) { document.documentElement.classList.add("no-webgl"); return; }

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- GLSL partilhado ---------- */
  const COMMON = `
  precision highp float;
  uniform float uTime;
  uniform vec3 uSun;
  float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float vnoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
  }
  float terrain(vec2 p){
    vec2 q = p*0.045;
    float h = 0.0, a = 0.55;
    mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 5; i++) {
      float n = 1.0 - abs(vnoise(q)*2.0 - 1.0);
      h += a*n*n;
      q = m*q; a *= 0.48;
    }
    // vale ao centro, por onde a câmara passa
    float valley = smoothstep(1.5, 13.0, abs(p.x + sin(p.y*0.045)*4.0));
    return h*8.5*(0.12 + 0.88*valley) - 1.0;
  }
  vec3 sky(vec3 d, float disc){
    float y = d.y;
    vec3 top = vec3(0.035, 0.045, 0.13);
    vec3 mid = vec3(0.24, 0.14, 0.32);
    vec3 hor = vec3(0.95, 0.46, 0.27);
    vec3 col = mix(hor, mid, smoothstep(-0.02, 0.16, y));
    col = mix(col, top, smoothstep(0.12, 0.55, y));
    float s = max(dot(d, uSun), 0.0);
    col += vec3(1.0, 0.5, 0.24)*pow(s, 8.0)*0.4;
    col += vec3(1.0, 0.52, 0.26)*pow(s, 40.0)*0.5;
    col += vec3(1.0, 0.52, 0.26)*pow(s, 40.0)*0.5*(disc - 1.0);
    // mantém o tom laranja em vez de desbotar para amarelo
    return col/max(1.0, max(col.r, max(col.g, col.b)));
  }`;

  /* ---------- Céu ---------- */
  const skyVS = `#version 300 es
  in vec2 aPos; out vec2 vNdc;
  void main(){ vNdc = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }`;
  const skyFS = `#version 300 es
  ${COMMON}
  in vec2 vNdc; out vec4 o;
  uniform vec3 uRight, uUp, uFwd; uniform vec2 uTan;
  void main(){
    vec3 d = normalize(uFwd + uRight*vNdc.x*uTan.x + uUp*vNdc.y*uTan.y);
    vec3 col = sky(d, 1.0);
    // estrelas
    vec2 sp = vec2(atan(d.x, -d.z), d.y)*vec2(260.0, 260.0);
    vec2 cell = floor(sp);
    float h = hash(cell);
    if (h > 0.985) {
      vec2 c = fract(sp) - 0.5 - (vec2(hash(cell+1.7), hash(cell+3.1))-0.5)*0.6;
      float tw = 0.55 + 0.45*sin(uTime*(1.5+h*3.0) + h*40.0);
      float star = smoothstep(0.16, 0.0, length(c))*tw;
      col += vec3(1.0, 0.95, 0.85)*star*smoothstep(0.08, 0.4, d.y)*1.3;
    }
    o = vec4(col, 1.0);
  }`;

  /* ---------- Montanhas ---------- */
  const terVS = `#version 300 es
  ${COMMON}
  in vec2 aGrid;
  uniform mat4 uPV; uniform float uSnap, uFrac;
  out vec3 vW; out float vH;
  void main(){
    vec2 s = vec2(aGrid.x, aGrid.y - uSnap);
    float h = terrain(s);
    vec3 w = vec3(aGrid.x, h, aGrid.y + uFrac);
    vW = w; vH = h;
    gl_Position = uPV*vec4(w, 1.0);
  }`;
  const terFS = `#version 300 es
  ${COMMON}
  in vec3 vW; in float vH; out vec4 o;
  uniform vec3 uCam;
  void main(){
    vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
    if (n.y < 0.0) n = -n;
    vec3 grass = vec3(0.09, 0.19, 0.10);
    vec3 heath = vec3(0.24, 0.22, 0.14);
    vec3 rock  = vec3(0.34, 0.30, 0.33);
    vec3 snow  = vec3(0.92, 0.88, 0.86);
    float slope = 1.0 - n.y;
    vec3 base = mix(grass, heath, smoothstep(0.5, 3.0, vH));
    base = mix(base, rock, smoothstep(2.5, 5.5, vH) + smoothstep(0.35, 0.6, slope)*0.6);
    base = mix(base, snow, smoothstep(5.4, 6.4, vH)*smoothstep(0.6, 0.3, slope));
    float diff = max(dot(n, uSun), 0.0);
    vec3 light = vec3(1.0, 0.6, 0.34)*diff*1.35 + vec3(0.2, 0.22, 0.42)*(0.45 + 0.55*n.y);
    vec3 col = base*light;
    vec3 v = vW - uCam; float dist = length(v);
    float fog = 1.0 - exp(-dist*0.017);
    fog = clamp(fog + smoothstep(1.0, -2.0, vH)*0.15, 0.0, 1.0);
    col = mix(col, sky(normalize(vec3(v.x, max(v.y, 0.0)*0.15 + 0.01, v.z)), 0.0), fog);
    o = vec4(col, 1.0);
  }`;

  /* ---------- Luzes das aldeias e pirilampos ---------- */
  const ptVS = `#version 300 es
  ${COMMON}
  in vec3 aSeed; // x, z inicial, fase
  uniform mat4 uPV; uniform float uOffset, uDepth, uKind, uScale; uniform vec3 uCam;
  out float vA; out float vK;
  void main(){
    float z = mod(aSeed.y + uOffset, uDepth) - uDepth + 6.0;
    vec3 w;
    if (uKind < 0.5) {
      float h = terrain(vec2(aSeed.x, z - uOffset));
      w = vec3(aSeed.x, h + 0.08, z);
      vA = smoothstep(4.0, 2.2, h)*smoothstep(-1.2, -0.3, h)*1.4;
    } else {
      float t = uTime*0.35 + aSeed.z*6.2831;
      w = vec3(aSeed.x*0.55 + sin(t)*0.8, 1.6 + sin(t*1.3 + aSeed.z*9.0)*0.9 + aSeed.z*2.4, z);
      vA = 0.5 + 0.5*sin(uTime*2.0 + aSeed.z*30.0);
    }
    vec4 p = uPV*vec4(w, 1.0);
    float d = length(w - uCam);
    vA *= smoothstep(uDepth - 6.0, uDepth*0.5, -z + 6.0) * smoothstep(0.5, 3.0, d);
    vK = uKind;
    gl_PointSize = clamp(uScale*(uKind < 0.5 ? 85.0 : 46.0)/d, 2.0, 28.0);
    gl_Position = p;
  }`;
  const ptFS = `#version 300 es
  precision highp float;
  in float vA; in float vK; out vec4 o;
  void main(){
    float r = length(gl_PointCoord - 0.5)*2.0;
    float g = exp(-r*r*4.0) + smoothstep(0.35, 0.0, r)*0.8;
    vec3 c = vK < 0.5 ? vec3(1.0, 0.72, 0.32) : vec3(1.0, 0.86, 0.45);
    o = vec4(c*g*vA, 1.0);
  }`;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }

  let skyP, terP, ptP;
  try {
    skyP = program(skyVS, skyFS);
    terP = program(terVS, terFS);
    ptP = program(ptVS, ptFS);
  } catch (e) {
    console.warn("Serra 3D indisponível:", e);
    document.documentElement.classList.add("no-webgl");
    return;
  }

  /* ---------- Geometria ---------- */
  const CELL = 0.5, HALF_W = 46, DEPTH = 96, NEAR_Z = 6;
  const nx = Math.round((HALF_W*2)/CELL), nz = Math.round((DEPTH + NEAR_Z)/CELL);
  const verts = new Float32Array((nx + 1)*(nz + 1)*2);
  let k = 0;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { verts[k++] = -HALF_W + i*CELL; verts[k++] = NEAR_Z - j*CELL; }
  const idx = new Uint32Array(nx*nz*6);
  k = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j*(nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }

  function vao(prog, attr, data, size) {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog.p, attr);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return v;
  }
  const skyVao = vao(skyP, "aPos", new Float32Array([-1, -1, 3, -1, -1, 3]), 2);
  const terVao = vao(terP, "aGrid", verts, 2);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

  let seed = 7;
  const rnd = () => ((seed = (seed*16807) % 2147483647) - 1)/2147483646;
  const VILLAGES = 520, FLIES = 90;
  const vd = new Float32Array(VILLAGES*3);
  for (let i = 0; i < VILLAGES;) {
    // agrupadas em pequenas aldeias
    const cx = (rnd()*2 - 1)*34, cz = rnd()*DEPTH;
    const n = 1 + Math.floor(rnd()*7);
    for (let m = 0; m < n && i < VILLAGES; m++, i++) {
      vd[i*3] = cx + (rnd() - 0.5)*1.6; vd[i*3 + 1] = cz + (rnd() - 0.5)*1.6; vd[i*3 + 2] = rnd();
    }
  }
  const fd = new Float32Array(FLIES*3);
  for (let i = 0; i < FLIES; i++) { fd[i*3] = (rnd()*2 - 1)*14; fd[i*3 + 1] = rnd()*40; fd[i*3 + 2] = rnd(); }
  const villVao = vao(ptP, "aSeed", vd, 3);
  const flyVao = vao(ptP, "aSeed", fd, 3);
  gl.bindVertexArray(null);

  /* ---------- Matemática ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0]/l, a[1]/l, a[2]/l]; };
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0; for (let i = 0; i < 4; i++) s += a[i*4 + r]*b[c*4 + i]; o[c*4 + r] = s;
    }
    return o;
  }
  function perspective(fovY, asp, n, f) {
    const t = 1/Math.tan(fovY/2), o = new Float32Array(16);
    o[0] = t/asp; o[5] = t; o[10] = (f + n)/(n - f); o[11] = -1; o[14] = 2*f*n/(n - f);
    return o;
  }
  function lookAt(eye, fwd, upHint) {
    const z = norm([-fwd[0], -fwd[1], -fwd[2]]), x = norm(cross(upHint, z)), y = cross(z, x);
    return {
      m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]),
      x, y,
    };
  }
  const SUN = norm([0.06, 0.01, -1]);

  /* ---------- Estado ---------- */
  let W = 0, H = 0, dpr = 1;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let scrollP = 0, visible = true, raf = 0, last = performance.now(), clock = 0, slowFrames = 0;

  function resize() {
    const r = canvas.getBoundingClientRect();
    const cap = window.innerWidth < 760 ? 1.25 : 1.6;
    dpr = Math.min(window.devicePixelRatio || 1, cap);
    W = Math.max(1, Math.round(r.width*dpr)); H = Math.max(1, Math.round(r.height*dpr));
    canvas.width = W; canvas.height = H;
    if (reduceMotion) draw(18);
  }

  function draw(t) {
    gl.viewport(0, 0, W, H);
    const asp = W/H;
    const fov = (asp < 1 ? 68 : 50)*Math.PI/180;
    const speed = 1.6;
    const offset = t*speed;
    const snap = Math.floor(offset/CELL)*CELL, frac = offset - snap;

    pointer.x += (pointer.tx - pointer.x)*0.04;
    pointer.y += (pointer.ty - pointer.y)*0.04;
    const yaw = pointer.x*0.12, pitch = -0.085 - pointer.y*0.05 - scrollP*0.12;
    const eye = [pointer.x*-0.6, 3.4 + scrollP*2.2, 4.5];
    const fwd = norm([Math.sin(yaw), Math.sin(pitch), -Math.cos(yaw)]);
    const cam = lookAt(eye, fwd, [0, 1, 0]);
    const proj = perspective(fov, asp, 0.1, 160);
    const pv = mul(proj, cam.m);
    const tanY = Math.tan(fov/2);

    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(skyP.p);
    gl.uniform1f(skyP.u.uTime, t); gl.uniform3fv(skyP.u.uSun, SUN);
    gl.uniform3fv(skyP.u.uRight, cam.x); gl.uniform3fv(skyP.u.uUp, cam.y); gl.uniform3fv(skyP.u.uFwd, fwd);
    gl.uniform2f(skyP.u.uTan, tanY*asp, tanY);
    gl.bindVertexArray(skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(terP.p);
    gl.uniformMatrix4fv(terP.u.uPV, false, pv);
    gl.uniform1f(terP.u.uSnap, snap); gl.uniform1f(terP.u.uFrac, frac);
    gl.uniform1f(terP.u.uTime, t); gl.uniform3fv(terP.u.uSun, SUN); gl.uniform3fv(terP.u.uCam, eye);
    gl.bindVertexArray(terVao); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    gl.useProgram(ptP.p);
    gl.uniformMatrix4fv(ptP.u.uPV, false, pv);
    gl.uniform1f(ptP.u.uTime, t); gl.uniform3fv(ptP.u.uCam, eye);
    gl.uniform1f(ptP.u.uOffset, offset); gl.uniform1f(ptP.u.uDepth, DEPTH);
    gl.uniform1f(ptP.u.uScale, H/900*Math.min(dpr, 1.6));
    gl.uniform1f(ptP.u.uKind, 0); gl.bindVertexArray(villVao); gl.drawArrays(gl.POINTS, 0, VILLAGES);
    gl.uniform1f(ptP.u.uDepth, 40);
    gl.uniform1f(ptP.u.uKind, 1); gl.bindVertexArray(flyVao); gl.drawArrays(gl.POINTS, 0, FLIES);
    gl.depthMask(true);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last)/1000); last = now;
    clock += dt;
    // se o aparelho for lento, baixa a resolução uma vez
    if (dt > 0.034) { if (++slowFrames > 40 && dpr > 1) { slowFrames = -1e9; dpr = 1; W = Math.round(canvas.clientWidth); H = Math.round(canvas.clientHeight); canvas.width = W; canvas.height = H; } }
    draw(clock + 18);
    raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
  }
  function start() { if (!raf && !reduceMotion) { last = performance.now(); raf = requestAnimationFrame(loop); } }

  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pointermove", (e) => {
    pointer.tx = (e.clientX/window.innerWidth)*2 - 1;
    pointer.ty = (e.clientY/window.innerHeight)*2 - 1;
  }, { passive: true });
  window.addEventListener("scroll", () => {
    scrollP = Math.min(1, window.scrollY/Math.max(1, canvas.clientHeight));
  }, { passive: true });
  document.addEventListener("visibilitychange", start);
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) start(); }).observe(canvas);

  resize();
  draw(18);
  canvas.classList.add("ready");
  start();
})();
