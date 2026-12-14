'use strict';
/* =========================================================================
   Pixel pipeline: the world is drawn small and shown big.

   The game keeps drawing with ordinary Canvas 2D calls, but into low-res
   buffers (about 540 rows, so one art pixel is about 2 screen pixels at
   1080p), and the result is scaled up with nearest-neighbour sampling.

   Three buffers:
   - scene:  the backdrop and the islands (opaque);
   - actors: fighters, foes, projectiles, spells, particles, markers, text;
   - glow:   every additive draw ('lighter' / 'screen'), i.e. light.
   The actors and glow buffers are drawn through one split context: state and
   path calls go to both, and each paint call goes to the buffer its blend mode
   belongs to. So the existing draw code needs no changes to feed the glow layer.

   A WebGL pass then composites the three at buffer resolution:
   - actors: solid pixels stay, faint pixels blend in as real translucency,
     and every empty pixel next to a solid one becomes a 1 px "sel-out"
     outline (a dark, cool version of the neighbour's colour, not flat black);
   - glow: light is quantised to a few steps and dithered between them, so
     halos read as stepped pixel light instead of smooth gradients.
   With cinematic shaders on (the default), the same pass also lights the
   scene like a film frame: a rim light on every actor's sun-facing edge and a
   cool falloff on its far side, a soft occlusion halo and drop shadow that lift
   actors off the backdrop, a stepped bloom around light, a filmic grade
   (cool shadows, warm highlights, an S-curve), a vignette and fine grain.
   The backdrop is always dimmed a touch so the fight reads first.
   The composite renders straight into an on-screen WebGL canvas that the
   browser scales up with hard edges, so there is no full-resolution copy per
   frame; the 2D canvas above it only carries screen overlays.
   Without WebGL the three buffers are simply stacked (still pixelated).
   ========================================================================= */

const PixelPipe = (() => {
  const ROWS = 540;                       // target buffer height (device rows / P)

  let P = 2, bw = 0, bh = 0;
  let scene, sctx, act, actx, glow, gctx, split;
  let gl = null, glc = null, prog = null, tex = [], uRes = null, uOutline = null, uLight = null, uRim = null, uCine = null, uTime = null, uDim = null, uBloom = null, uImpact = null, uSun = null, uEnv = null, uFog = null, uPlate = null, plate = false, ok = false;
  let sun = [0.75, 0.75], impact = 0;
  let light = [0.45, 0.89], rim = [1, 0.85, 0.65];
  let env = [1, 0.2, 1, 1], fog = [0.7, 0.75, 0.8];
  let outline = true, cine = true, bloom = true, dpr = 1, mounted = false, texW = 0, texH = 0;
  const DIM = 0.92;                       // the backdrop always sits a touch darker than the fight

  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // pixel factor for a device-pixel canvas size
  function factor(dh) { return Math.max(1, Math.round(dh / ROWS)); }

  function resize(dw, dh, devPx) {
    dpr = devPx || 1;
    P = factor(dh);
    bw = Math.ceil(dw / P); bh = Math.ceil(dh / P);
    if (!scene) {
      scene = mk(bw, bh); act = mk(bw, bh); glow = mk(bw, bh);
      sctx = scene.getContext('2d'); actx = act.getContext('2d'); gctx = glow.getContext('2d');
      split = makeSplit(actx, gctx);
      initGL();
    }
    for (const c of [scene, act, glow]) { c.width = bw; c.height = bh; }
    if (glc) { glc.width = bw; glc.height = bh; texW = texH = 0; fitScreen(); }
    for (const c of [sctx, actx, gctx]) c.imageSmoothingEnabled = false;
  }

  /* ------------------------------------------------------- split context */
  const PAINT = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText', 'drawImage', 'clearRect', 'putImageData']);
  const FIRST_ONLY = new Set(['createLinearGradient', 'createRadialGradient', 'createConicGradient', 'createPattern', 'measureText',
    'getTransform', 'getImageData', 'createImageData', 'getLineDash', 'isPointInPath', 'isPointInStroke', 'getContextAttributes']);
  const ADDITIVE = new Set(['lighter', 'screen', 'plus-lighter']);
  function makeSplit(a, g) {
    const o = {};
    let mode = 'source-over', target = a;
    const stack = [];
    const proto = CanvasRenderingContext2D.prototype;
    for (const k of Object.getOwnPropertyNames(proto)) {
      const d = Object.getOwnPropertyDescriptor(proto, k);
      if (k === 'constructor' || k === 'canvas' || k === 'globalCompositeOperation') continue;
      if (typeof d.value === 'function') {
        const f = d.value;
        if (PAINT.has(k)) o[k] = function () { return f.apply(target, arguments); };
        else if (FIRST_ONLY.has(k)) o[k] = function () { return f.apply(a, arguments); };
        else if (k === 'save') o[k] = function () { stack.push(mode); f.call(a); f.call(g); };
        else if (k === 'restore') o[k] = function () { f.call(a); f.call(g); if (stack.length) setMode(stack.pop()); };
        else o[k] = function () { f.apply(a, arguments); return f.apply(g, arguments); };
      } else if (d.set) {
        Object.defineProperty(o, k, { get() { return a[k]; }, set(v) { a[k] = v; g[k] = v; } });
      }
    }
    // the roundRect polyfill may live on the instance prototype chain only
    if (!o.roundRect && a.roundRect) o.roundRect = function () { a.roundRect.apply(a, arguments); g.roundRect.apply(g, arguments); };
    function setMode(m) {
      mode = m;
      if (ADDITIVE.has(m)) { target = g; g.globalCompositeOperation = 'lighter'; a.globalCompositeOperation = 'source-over'; }
      else { target = a; a.globalCompositeOperation = m; g.globalCompositeOperation = 'source-over'; }
    }
    Object.defineProperty(o, 'globalCompositeOperation', { get() { return mode; }, set: setMode });
    Object.defineProperty(o, 'canvas', { get() { return a.canvas; } });
    o.__reset = () => { stack.length = 0; setMode('source-over'); };
    return o;
  }

  /* ------------------------------------------------------------- WebGL */
  const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  const FS = `
precision mediump float;
uniform sampler2D uScene, uAct, uGlow;
uniform vec2 uRes;
uniform float uOutline;
uniform vec2 uLight;
uniform vec3 uRim;
uniform float uCine, uTime, uDim, uBloom, uImpact, uPlate;
uniform vec2 uSun;
// lighting environment (time of day): x god-ray strength, y fog density, z sun warmth in the grade,
// w local light spill from emissive effects onto the world
uniform vec4 uEnv;
uniform vec3 uFog;
float bayer(vec2 p) {
  vec2 q = mod(floor(p), 4.0);
  float x = q.x, y = q.y;
  // 4x4 Bayer: 4 * B2(x mod 2, y mod 2) + B2(x / 2, y / 2), with B2 = [0 2; 3 1]
  float a = mod(x, 2.0), b = mod(y, 2.0), c = floor(x / 2.0), d = floor(y / 2.0);
  float lo = (a < 0.5 && b < 0.5) ? 0.0 : (a > 0.5 && b > 0.5) ? 1.0 : (a > 0.5) ? 2.0 : 3.0;
  float hi = (c < 0.5 && d < 0.5) ? 0.0 : (c > 0.5 && d > 0.5) ? 1.0 : (c > 0.5) ? 2.0 : 3.0;
  return (lo * 4.0 + hi + 0.5) / 16.0;
}
vec4 A(vec2 px) { return texture2D(uAct, px / uRes); }
// only opaque pixels count as solid; faint ones (shadows, soft shading, fades) are blended as
// true translucency instead of a dotty ordered dither
bool solid(vec4 c, vec2 q) { return c.a >= 0.55; }
// look at one neighbour: count it if it renders solid, and keep the strongest one (diagonals
// weigh a little less, so an edge pixel takes its colour from the side it shares)
void probe(vec2 px, vec2 o, float wt, inout vec4 best, inout vec2 bo, inout float bw, inout float cnt, inout vec3 sum) {
  vec4 m = A(px + o);
  if (solid(m, px + o)) {
    vec3 c = m.rgb / max(m.a, 0.001);
    cnt += 1.0; sum += c;
    float w = m.a * wt;
    if (w > bw) { bw = w; best = vec4(c, 1.0); bo = o; }
  }
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 S(vec2 q) { return texture2D(uScene, q).rgb; }
vec3 G(vec2 q) { return texture2D(uGlow, q).rgb; }
// filmic shoulder: values pass straight through up to the knee, then roll off smoothly toward
// white instead of clipping, so stacked light burns out like film rather than flattening
vec3 shoulder(vec3 x) {
  vec3 k = vec3(0.68);
  vec3 o = k + (1.0 - k) * (1.0 - exp(-(x - k) / (1.0 - k)));
  return mix(x, o, step(k, x));
}
void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  vec2 t = 1.0 / uRes;
  float th = bayer(px);
  bool cine = uCine > 0.5, hi = cine && uBloom > 0.5;
  float aspect = uRes.x / uRes.y;
  // ---------------------------------------------------------------- backdrop
  vec3 col;
  if (cine) {
    // lens: the backdrop's colour channels part slightly toward the frame edges, and kick
    // outward on heavy impacts
    vec2 off = (uv - 0.5) * (0.0009 * dot(uv - 0.5, uv - 0.5) * 4.0 + uImpact * 0.012);
    col = vec3(S(uv + off).r, S(uv).g, S(uv - off).b) * uDim;
    // atmosphere: a realm-tinted mist rising out of the abyss at the bottom of the frame
    float mist = smoothstep(0.34, 0.0, uv.y);
    if (uPlate < 0.5) col = mix(col, uFog * 0.5 + vec3(0.03, 0.04, 0.07), mist * uEnv.y);
  } else col = S(uv) * uDim;
  vec4 a = A(px);
  bool so = solid(a, px);
  // ------------------------------------------------------- light gathered once
  vec3 g = G(uv), b1 = vec3(0.0), b2 = vec3(0.0), b3 = vec3(0.0);
  if (cine) {
    b1 = G(uv + t * vec2(3.0, 0.0)) + G(uv + t * vec2(-3.0, 0.0)) + G(uv + t * vec2(0.0, 3.0)) + G(uv + t * vec2(0.0, -3.0));
    b2 = G(uv + t * vec2(6.0, 5.0)) + G(uv + t * vec2(-6.0, 5.0)) + G(uv + t * vec2(6.0, -5.0)) + G(uv + t * vec2(-6.0, -5.0));
  }
  if (hi) b3 = G(uv + t * vec2(13.0, 0.0)) + G(uv + t * vec2(-13.0, 0.0)) + G(uv + t * vec2(0.0, 12.0)) + G(uv + t * vec2(0.0, -12.0));
  if (cine && a.a < 0.01) {
    // depth: a soft occlusion halo hugs every actor and a short drop shadow falls away from the
    // sun, so fighters and foes sit in front of the backdrop instead of on it
    float occ = A(px + vec2(3.0, 0.0)).a + A(px + vec2(-3.0, 0.0)).a + A(px + vec2(0.0, 3.0)).a + A(px + vec2(0.0, -3.0)).a
              + A(px + vec2(2.0, 2.0)).a + A(px + vec2(-2.0, 2.0)).a + A(px + vec2(2.0, -2.0)).a + A(px + vec2(-2.0, -2.0)).a;
    float sh = max(A(px + uLight * 3.0).a, A(px + uLight * 5.0).a * 0.6);
    col *= 1.0 - min(0.32, occ * 0.03 + sh * 0.18);
  }
  // emissive light: spells, orbs and lanterns light the stone, grass and sky around them (multiplied
  // by the surface's own colour, so it reads as light falling on it rather than a glow on top)
  if (hi && !so) col += (b2 * 0.2 + b3 * 0.22) * (col * 1.3 + 0.02) * uEnv.w;
  // ------------------------------------------------------------------ actors
  if (so) {
    col = a.rgb / max(a.a, 0.001);
    if (cine) {
      // key light: pixels whose sun side opens onto empty space catch a warm rim, pixels whose
      // far side does fall off into a cool shade, so every body reads as a lit, rounded form
      float r1 = 1.0 - min(1.0, A(px + uLight).a * 1.6);
      float r2 = 1.0 - min(1.0, A(px + uLight * 2.0).a * 1.6);
      float rimK = clamp(r1 * 0.75 + r2 * 0.35, 0.0, 1.0);
      float far = 1.0 - min(1.0, A(px - uLight * 2.0).a * 1.6);
      float lum = luma(col);
      col = mix(col, col * vec3(0.7, 0.76, 0.96), far * 0.4);
      // the rim is a thin warm edge, not a wash: it fades on already-bright pixels so FX and pale bodies never blow out
      col += uRim * rimK * (0.09 + 0.14 * (1.0 - lum)) * (1.0 - 0.6 * smoothstep(0.55, 0.9, lum));
      // spell light: fire, lightning and glows nearby actually light the bodies around them,
      // tinting the skin they fall on (multiplied by its colour, so it reads as light, not haze)
      vec3 near = b2 * 0.16 + b3 * 0.16;
      col += near * (col * 1.1 + 0.02);
      // bounce: the environment's own colour, picked up from just below and above the pixel,
      // settles every body into the realm's palette
      if (hi) {
        vec3 env = S(uv + t * vec2(0.0, -16.0)) * 0.55 + S(uv + t * vec2(0.0, 18.0)) * 0.45;
        // pale bodies keep their own white: the bounce fades out as a pixel gets brighter and greyer
        float pale = smoothstep(0.55, 0.9, luma(col)) * (1.0 - smoothstep(0.04, 0.2, max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b))));
        col = mix(col, col * (0.6 + env * 0.85), 0.16 * (1.0 - pale * 0.8));
      }
    }
  } else {
    if (a.a > 0.01) col = col * (1.0 - a.a) + a.rgb;   // premultiplied "over"
  }
  if (!so && uOutline > 0.5) {
    vec4 best = vec4(0.0); vec2 bo = vec2(0.0); float bw = 0.0, cnt = 0.0; vec3 sum = vec3(0.0);
    probe(px, vec2( 1.0,  0.0), 1.0,  best, bo, bw, cnt, sum);
    probe(px, vec2(-1.0,  0.0), 1.0,  best, bo, bw, cnt, sum);
    probe(px, vec2( 0.0,  1.0), 1.0,  best, bo, bw, cnt, sum);
    probe(px, vec2( 0.0, -1.0), 1.0,  best, bo, bw, cnt, sum);
    probe(px, vec2( 1.0,  1.0), 0.85, best, bo, bw, cnt, sum);
    probe(px, vec2(-1.0,  1.0), 0.85, best, bo, bw, cnt, sum);
    probe(px, vec2( 1.0, -1.0), 0.85, best, bo, bw, cnt, sum);
    probe(px, vec2(-1.0, -1.0), 0.85, best, bo, bw, cnt, sum);
    if (cnt >= 5.0) {
      // a pinhole inside a body (a fade's dither, a thin joint): fill it, never outline it
      col = sum / cnt;
    } else if (cnt > 0.0) {
      vec3 c = best.rgb;
      // soft, nearly invisible non-black sel-out: tinted with the sprite's own pigment
      // and blended gently into the backdrop so characters and move assets read cleanly without dark outlines
      vec3 softShade = mix(c * vec3(0.76, 0.80, 0.88), uRim, 0.22);
      vec3 softLit   = mix(c * 0.94, uRim, 0.48);
      float lit = dot(normalize(-bo), uLight);
      float k = smoothstep(0.05, 0.85, lit);
      vec3 edge = mix(softShade, softLit, k);
      col = mix(col, edge, mix(0.32, 0.46, k));
    }
  }
  // ------------------------------------------------------------------- light
  if (!cine) {
    // the flat look: light quantised into steps and dithered between them
    gl_FragColor = vec4(clamp(col + floor(g * 5.0 + th) / 5.0, 0.0, 1.0), 1.0);
    return;
  }
  col += g * 0.85;
  // bloom: light spills past its edges in three widening rings
  col += b1 * 0.06 + b2 * 0.045 + b3 * 0.03;
  if (hi) {
    // anamorphic streaks: bright light smears into a thin, cool horizontal flare
    vec3 st = G(uv + t * vec2(9.0, 0.0)) + G(uv + t * vec2(-9.0, 0.0));
    vec3 st2 = G(uv + t * vec2(20.0, 0.0)) + G(uv + t * vec2(-20.0, 0.0));
    vec3 st3 = G(uv + t * vec2(36.0, 0.0)) + G(uv + t * vec2(-36.0, 0.0));
    vec3 streak = st * 0.035 + st2 * 0.022 + st3 * 0.012;
    col += streak * vec3(0.7, 0.86, 1.25);
    // god rays: march from the pixel toward the sun, gathering the bright sky it passes; islands,
    // trees and fighters in the way block it, so their silhouettes cut shafts through the light
    vec2 ds = (uv - uSun) * vec2(aspect, 1.0);
    float dist = length(ds);
    float fall = 1.0 - smoothstep(0.05, 1.2, dist);
    if (fall > 0.01 && uPlate < 0.5) {   // pixels too far from the sun to catch any shaft skip the march
      vec2 dir = (uv - uSun) * (0.55 / 8.0);
      vec2 q = uv - dir * th;
      float ray = 0.0, decay = 1.0;
      for (int i = 0; i < 8; i++) {
        q -= dir;
        float br = max(0.0, luma(S(q)) - 0.6) * 2.5;
        br *= 1.0 - texture2D(uAct, q).a;
        ray += br * decay;
        decay *= 0.86;
      }
      col += uRim * ray * 0.07 * fall * uEnv.x;
    }
    // lens flare: when the sun itself is in frame and nothing stands in front of it, a soft
    // halo blooms round it and three ghosts line up through the centre of the frame
    if (uPlate < 0.5 && uSun.x > -0.1 && uSun.x < 1.1 && uSun.y > -0.1 && uSun.y < 1.1) {
      float vis = smoothstep(0.58, 0.9, luma(S(uSun))) * (1.0 - texture2D(uAct, uSun).a);
      if (vis > 0.0) {
        col += uRim * vis * 0.16 * exp(-dist * 7.0);
        vec2 axis = vec2(0.5) - uSun;
        vec2 g1 = (uv - (uSun + axis * 0.7)) * vec2(aspect, 1.0);
        vec2 g2 = (uv - (uSun + axis * 1.35)) * vec2(aspect, 1.0);
        vec2 g3 = (uv - (uSun + axis * 1.75)) * vec2(aspect, 1.0);
        col += vis * 0.045 * smoothstep(0.045, 0.02, length(g1)) * uRim;
        col += vis * 0.04 * smoothstep(0.08, 0.06, length(g2)) * smoothstep(0.03, 0.07, length(g2)) * vec3(0.55, 0.85, 1.0);
        col += vis * 0.05 * smoothstep(0.025, 0.008, length(g3)) * vec3(0.9, 0.6, 1.0);
      }
    }
  }
  // ------------------------------------------------------------------- grade
  // exposure into a filmic shoulder: stacked light rolls off to white instead of clipping
  col = shoulder(col) / 0.97;
  float l = luma(col);
  // a touch more colour, held back in the deepest shadows so they stay rich instead of muddy
  col = mix(vec3(l), col, 1.1 + 0.1 * smoothstep(0.12, 0.55, l) * (1.0 - smoothstep(0.75, 0.95, l)));
  // split tone: shadows lean cool and violet, highlights take the realm's sun colour
  float shd = (1.0 - l) * (1.0 - l);
  col += vec3(-0.022, 0.004, 0.045) * shd + (uRim - vec3(0.8)) * 0.06 * uEnv.z * l * l;
  // a soft toe lifts pure black a hair (film never quite reaches it), then a filmic S-curve
  col = clamp(col, 0.0, 1.0);
  col = col * 0.98 + 0.006;
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.36);
  // impact punch: a beat of extra contrast on heavy hits
  col = mix(col, clamp((col - 0.5) * 1.18 + 0.5, 0.0, 1.0), uImpact * 0.6);
  // vignette, tinted toward the cool shadow colour rather than plain black
  vec2 vq = (uv - 0.5) * vec2(1.0, 0.85);
  float v = smoothstep(0.1, 0.46, dot(vq, vq));
  if (uPlate < 0.5) col *= mix(vec3(1.0), vec3(0.62, 0.6, 0.72), v * 0.72);
  // film grain, refreshed at 24 frames a second and strongest in the midtones
  float n = fract(sin(dot(mod(px, 128.0) + floor(uTime * 24.0) * 17.0, vec2(12.9898, 78.233))) * 43758.5453);
  if (uPlate < 0.5) col += (n - 0.5) * (0.012 + 0.018 * (1.0 - abs(l - 0.5) * 2.0));
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
  function initGL() {
    try {
      glc = mk(bw, bh);
      glc.id = 'stageGL';
      glc.setAttribute('aria-hidden', 'true');
      gl = glc.getContext('webgl', { premultipliedAlpha: false, alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
      if (!gl) return;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['uScene', 'uAct', 'uGlow'].forEach((n, i) => {
        const t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(gl.getUniformLocation(prog, n), i);
        tex.push(t);
      });
      uRes = gl.getUniformLocation(prog, 'uRes'); uOutline = gl.getUniformLocation(prog, 'uOutline');
      uLight = gl.getUniformLocation(prog, 'uLight'); uRim = gl.getUniformLocation(prog, 'uRim');
      uCine = gl.getUniformLocation(prog, 'uCine'); uTime = gl.getUniformLocation(prog, 'uTime');
      uDim = gl.getUniformLocation(prog, 'uDim'); uBloom = gl.getUniformLocation(prog, 'uBloom'); uPlate = gl.getUniformLocation(prog, 'uPlate');
      uImpact = gl.getUniformLocation(prog, 'uImpact'); uSun = gl.getUniformLocation(prog, 'uSun');
      uEnv = gl.getUniformLocation(prog, 'uEnv'); uFog = gl.getUniformLocation(prog, 'uFog');
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      ok = true;
    } catch (e) { ok = false; gl = null; }
  }

  // start a frame: clear the actor and glow buffers
  function begin() {
    actx.setTransform(1, 0, 0, 1, 0, 0); actx.clearRect(0, 0, bw, bh);
    gctx.setTransform(1, 0, 0, 1, 0, 0); gctx.clearRect(0, 0, bw, bh);
    split.__reset();
    split.globalAlpha = 1;
  }

  // the WebGL canvas sits on screen under the 2D canvas, at buffer size; CSS blows it up with hard
  // edges (each buffer pixel is exactly P device pixels), so no full-resolution copy is made
  function mount(under) {
    if (!ok || mounted || !under || !under.parentNode) return;
    under.parentNode.insertBefore(glc, under);
    mounted = true;
    fitScreen();
  }
  function fitScreen() {
    if (!mounted) return;
    const st = glc.style;
    st.position = 'fixed'; st.left = '0'; st.top = '0'; st.pointerEvents = 'none';
    st.imageRendering = 'pixelated';
    st.width = (bw * P / dpr) + 'px'; st.height = (bh * P / dpr) + 'px';
  }
  let onScreen = false;
  function showGL(v) { if (mounted && v !== onScreen) { onScreen = v; glc.style.visibility = v ? 'visible' : 'hidden'; } }

  // composite the three buffers: on screen through WebGL when it's mounted, else into dst
  function present(dst) {
    dst.setTransform(1, 0, 0, 1, 0, 0);
    dst.imageSmoothingEnabled = false;
    dst.globalCompositeOperation = 'source-over'; dst.globalAlpha = 1;
    if (ok) {
      gl.viewport(0, 0, bw, bh);
      const fresh = texW !== bw || texH !== bh;
      [scene, act, glow].forEach((c, i) => {
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]);
        // same size as last frame: update in place instead of reallocating the texture
        if (fresh) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
        else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c);
      });
      texW = bw; texH = bh;
      gl.uniform2f(uRes, bw, bh); gl.uniform1f(uOutline, outline ? 1 : 0);
      gl.uniform2f(uLight, light[0], light[1]); gl.uniform3f(uRim, rim[0], rim[1], rim[2]);
      gl.uniform1f(uCine, cine ? 1 : 0); gl.uniform1f(uBloom, bloom ? 1 : 0); gl.uniform1f(uDim, plate ? 1 : DIM); gl.uniform1f(uPlate, plate ? 1 : 0);
      gl.uniform1f(uTime, (performance.now() / 1000) % 1000);
      gl.uniform1f(uImpact, impact); gl.uniform2f(uSun, sun[0], sun[1]);
      gl.uniform4f(uEnv, env[0], env[1], env[2], env[3]); gl.uniform3f(uFog, fog[0], fog[1], fog[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (mounted) { showGL(true); dst.clearRect(0, 0, dst.canvas.width, dst.canvas.height); }
      else dst.drawImage(glc, 0, 0, bw * P, bh * P);
    } else {
      dst.drawImage(scene, 0, 0, bw * P, bh * P);
      dst.fillStyle = `rgba(0,0,0,${1 - DIM})`; dst.fillRect(0, 0, bw * P, bh * P);
      dst.drawImage(act, 0, 0, bw * P, bh * P);
      dst.globalCompositeOperation = 'lighter';
      dst.drawImage(glow, 0, 0, bw * P, bh * P);
      dst.globalCompositeOperation = 'source-over';
    }
    dst.imageSmoothingEnabled = true;
  }

  // a small DOM canvas (shop mannequins, item art) drawn at one art pixel per 2 CSS px and shown
  // with nearest-neighbour scaling; returns its context, already scaled to CSS px
  function pixCanvas(cv, w, h) {
    const k = 0.5;
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    cv.style.imageRendering = 'pixelated';
    const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.imageSmoothingEnabled = false;
    return g;
  }

  return {
    resize, begin, present, factor, pixCanvas, mount, hide: () => showGL(false),
    get P() { return P; }, get w() { return bw; }, get h() { return bh; },
    get scene() { return sctx; }, get actors() { return split; },
    get gl() { return ok; },
    enabled: true,           // off only for A/B timing in tests
    set outline(v) { outline = v; },
    // cinematic lighting and grade (Settings: Cinematic shaders); bloom is dropped in Performance mode
    set cinematic(v) { cine = !!v; }, get cinematic() { return cine; },
    set bloom(v) { bloom = !!v; },
    // store-art capture only: a flat backdrop plate (no mist, rays, flare, vignette or grain) for matting
    set plate(v) { plate = !!v; },
    // 0..1: a heavy hit's lens kick (chromatic split and a contrast punch), eased by the caller
    set impact(v) { impact = Math.max(0, Math.min(1, v || 0)); },
    // where the sun sits on screen (0..1, y down), for god rays and the lens flare
    setSun(x, y) { sun = [x, 1 - y]; },
    // where the realm's light comes from (a screen direction, y down) and its colour: the lit
    // side of every outline picks it up
    // the realm's lighting environment (see LIGHTING in realms.js): god rays, fog, grade warmth,
    // emissive spill, and the fog colour
    setEnv(e) {
      if (!e) return;
      env = [e.rays ?? 1, e.fog ?? 0.2, e.warm ?? 1, e.spill ?? 1];
      if (e.fogCol) { const n = parseInt(e.fogCol.slice(1, 7), 16); fog = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
    },
    setLight(dx, dy, hex) {
      const l = Math.hypot(dx, dy) || 1;
      light = [dx / l, -dy / l];   // GL's y points up
      if (hex) { const n = parseInt(hex.slice(1, 7), 16); rim = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
    },
  };
})();

/* =========================================================================
   PixelFont: a 5x7 bitmap font for in-world text (damage numbers, callouts,
   tags). Text is laid out in buffer pixels, so its pixels sit on the same grid
   as the art at any zoom: the world position is mapped through the current
   transform, then glyphs are filled as whole-pixel blocks of an integer size.
   ========================================================================= */
const PixelFont = (() => {
  // 7 rows each ('#' = on); glyphs are as wide as their rows
  const F = {
    A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
    C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
    D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
    E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
    F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
    G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
    H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
    J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
    K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
    L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
    M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
    N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
    O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
    Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
    R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
    W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
    X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
    Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
    Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
    '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
    '1': ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'],
    '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
    '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
    '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
    '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
    '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
    '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
    '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
    '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
    ' ': ['..', '..', '..', '..', '..', '..', '..'],
    '!': ['#', '#', '#', '#', '#', '.', '#'],
    '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
    '.': ['.', '.', '.', '.', '.', '.', '#'],
    ',': ['..', '..', '..', '..', '..', '.#', '#.'],
    ':': ['.', '.', '#', '.', '.', '#', '.'],
    '\'': ['#', '#', '.', '.', '.', '.', '.'],
    '-': ['...', '...', '...', '###', '...', '...', '...'],
    '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
    '×': ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
    '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
    '%': ['##..#', '##..#', '...#.', '..#..', '.#...', '#..##', '#..##'],
    '(': ['.#', '#.', '#.', '#.', '#.', '#.', '.#'],
    ')': ['#.', '.#', '.#', '.#', '.#', '.#', '#.'],
    '#': ['.#.#.', '#####', '.#.#.', '.#.#.', '#####', '.#.#.', '.....'],
    '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
    '·': ['.', '.', '.', '#', '.', '.', '.'],
  };
  const GLYPH = {};
  for (const k in F) GLYPH[k] = { w: F[k][0].length, rows: F[k] };
  function glyph(ch) { return GLYPH[ch] || GLYPH[ch.toUpperCase()] || GLYPH['?']; }
  function measure(str) { let w = 0; for (const ch of str) w += glyph(ch).w + 1; return Math.max(0, w - 1); }

  // draw str centred on world point (x, y); size is the cap height in world units
  function draw(c, str, x, y, size, color, opts = {}) {
    const T = c.getTransform();
    const k = Math.hypot(T.a, T.b);
    const s = Math.max(1, Math.round(size * k / 7));            // whole buffer pixels per font pixel
    const bx = T.a * x + T.c * y + T.e, by = T.b * x + T.d * y + T.f;
    const w = measure(str) * s, h = 7 * s;
    const x0 = Math.round(bx - (opts.align === 'left' ? 0 : w / 2)), y0 = Math.round(by - h / 2);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    const pass = (dx, dy, col) => {
      c.fillStyle = col;
      let cx = x0 + dx;
      for (const ch of str) {
        const g = glyph(ch);
        for (let r = 0; r < 7; r++) {
          const row = g.rows[r];
          for (let i = 0; i < row.length; i++) if (row[i] === '#') c.fillRect(cx + i * s, y0 + dy + r * s, s, s);
        }
        cx += (g.w + 1) * s;
      }
    };
    // a hard drop shadow one font pixel down-right, then the face
    pass(s, s, opts.shadow || 'rgba(16,10,26,1)');
    pass(0, 0, color);
    c.restore();
  }
  return { draw, measure };
})();
