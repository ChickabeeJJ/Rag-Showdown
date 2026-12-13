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
  let gl = null, glc = null, prog = null, tex = [], uRes = null, uOutline = null, uLight = null, uRim = null, uCine = null, uTime = null, uDim = null, uBloom = null, ok = false;
  let light = [0.45, 0.89], rim = [1, 0.85, 0.65];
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
uniform float uCine, uTime, uDim, uBloom;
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
void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  vec3 col = texture2D(uScene, uv).rgb * uDim;
  vec4 a = A(px);
  float th = bayer(px);
  bool so = solid(a, px);
  if (uCine > 0.5 && a.a < 0.01) {
    // depth: a soft occlusion halo hugs every actor and a short drop shadow falls away from the
    // sun, so fighters and foes sit in front of the backdrop instead of on it
    float occ = A(px + vec2(3.0, 0.0)).a + A(px + vec2(-3.0, 0.0)).a + A(px + vec2(0.0, 3.0)).a + A(px + vec2(0.0, -3.0)).a
              + A(px + vec2(2.0, 2.0)).a + A(px + vec2(-2.0, 2.0)).a + A(px + vec2(2.0, -2.0)).a + A(px + vec2(-2.0, -2.0)).a;
    float sh = max(A(px + uLight * 3.0).a, A(px + uLight * 5.0).a * 0.6);
    col *= 1.0 - min(0.3, occ * 0.03 + sh * 0.16);
  }
  if (so) {
    col = a.rgb / max(a.a, 0.001);
    if (uCine > 0.5) {
      // key light: pixels whose sun side opens onto empty space catch a warm rim, pixels whose
      // far side does fall off into a cool shade, so every body reads as a lit, rounded form
      float r1 = 1.0 - min(1.0, A(px + uLight).a * 1.6);
      float r2 = 1.0 - min(1.0, A(px + uLight * 2.0).a * 1.6);
      float rimK = clamp(r1 * 0.75 + r2 * 0.35, 0.0, 1.0);
      float far = 1.0 - min(1.0, A(px - uLight * 2.0).a * 1.6);
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, col * vec3(0.78, 0.82, 0.97), far * 0.32);
      col += uRim * rimK * (0.16 + 0.22 * (1.0 - lum));
    }
  } else {
    if (a.a > 0.01) col = col * (1.0 - a.a) + a.rgb;   // premultiplied "over"
  }
  if (!solid(a, px) && uOutline > 0.5) {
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
  // light: quantised into steps and dithered between them
  vec3 g = texture2D(uGlow, uv).rgb;
  // (with cinematic shaders on, light blends smoothly: faint halos never break up into dots)
  if (uCine < 0.5) g = floor(g * 5.0 + th) / 5.0;
  col += g;
  if (uCine > 0.5) {
    if (uBloom > 0.5) {
      // bloom: light spills past its edges in two rings, then steps like the rest of the light
      vec2 t = 1.0 / uRes;
      vec3 b1 = texture2D(uGlow, uv + t * vec2(3.0, 0.0)).rgb + texture2D(uGlow, uv + t * vec2(-3.0, 0.0)).rgb
              + texture2D(uGlow, uv + t * vec2(0.0, 3.0)).rgb + texture2D(uGlow, uv + t * vec2(0.0, -3.0)).rgb;
      vec3 b2 = texture2D(uGlow, uv + t * vec2(6.0, 5.0)).rgb + texture2D(uGlow, uv + t * vec2(-6.0, 5.0)).rgb
              + texture2D(uGlow, uv + t * vec2(6.0, -5.0)).rgb + texture2D(uGlow, uv + t * vec2(-6.0, -5.0)).rgb;
      vec3 bl = b1 * 0.085 + b2 * 0.06;
      col += bl;
    }
    // grade: a touch more colour, cool shadows and sun-warmed highlights, a gentle filmic S-curve
    col = min(col, 1.0);
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l), col, 1.1);
    col += vec3(-0.012, 0.0, 0.028) * (1.0 - l) + (uRim - vec3(0.8)) * 0.05 * l;
    col = clamp(col, 0.0, 1.0);
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.2);
    // vignette and fine animated grain
    vec2 q = (uv - 0.5) * vec2(1.0, 0.85);
    col *= 1.0 - 0.34 * smoothstep(0.1, 0.42, dot(q, q));
    float n = fract(sin(dot(mod(px, 128.0) + fract(uTime) * 41.0, vec2(12.9898, 78.233))) * 43758.5453);
    col += (n - 0.5) * 0.02;
  }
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
      uDim = gl.getUniformLocation(prog, 'uDim'); uBloom = gl.getUniformLocation(prog, 'uBloom');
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
      gl.uniform1f(uCine, cine ? 1 : 0); gl.uniform1f(uBloom, bloom ? 1 : 0); gl.uniform1f(uDim, DIM);
      gl.uniform1f(uTime, (performance.now() / 1000) % 1000);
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
    // where the realm's light comes from (a screen direction, y down) and its colour: the lit
    // side of every outline picks it up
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
