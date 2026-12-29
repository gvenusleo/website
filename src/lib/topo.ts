import { watchTheme } from "./theme";

interface TopoPalette {
  minor: string;
  ridge: string;
  major: string;
}

// Marching Squares 16 种状态对应的边对（边编号：0=上, 1=右, 2=下, 3=左）
const MS_TABLE: readonly (readonly [number, number])[][] = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [[3, 0], [2, 1]],
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [[3, 2], [0, 1]],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];

// 15 层细密等高线高程（间距 0.088），在平滑地形场上形成同心环抱的饱满韵律
const LEVELS = [
  -0.616, -0.528, -0.44, -0.352, -0.264, -0.176, -0.088, 0.0, 0.088, 0.176,
  0.264, 0.352, 0.44, 0.528, 0.616,
];
const ACTIVE_FRAME_MS = 32;
const IDLE_FRAME_MS = 56;

// 单位圆均匀 16 方向各向同性梯度表，避免轴向畸变与菱形棱角
const GRAD_X = new Float32Array(16);
const GRAD_Y = new Float32Array(16);
for (let i = 0; i < 16; i++) {
  const angle = (i * Math.PI * 2) / 16;
  GRAD_X[i] = Math.cos(angle);
  GRAD_Y[i] = Math.sin(angle);
}

// 确定性 2D 梯度噪声置换表（保证首屏构图舒展平衡）
const PERM = (() => {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let seed = 20261228;
  for (let i = 255; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  return perm;
})();

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function grad(hash: number, x: number, y: number): number {
  const idx = hash & 15;
  return GRAD_X[idx] * x + GRAD_Y[idx] * y;
}

function noise2d(x: number, y: number): number {
  const xi = Math.floor(x) & 255;
  const yi = Math.floor(y) & 255;
  const xf = x - Math.floor(x);
  const yf = y - Math.floor(y);
  const u = fade(xf);
  const v = fade(yf);

  const aa = PERM[PERM[xi] + yi];
  const ab = PERM[PERM[xi] + yi + 1];
  const ba = PERM[PERM[xi + 1] + yi];
  const bb = PERM[PERM[xi + 1] + yi + 1];

  const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
  const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
  return lerp(x1, x2, v) * 0.92;
}

// 端点坐标量化打包为 32 位整数键，避免每帧产生临时字符串
function packKey(x: number, y: number): number {
  const qx = (Math.round(x * 4) + 32768) & 0xffff;
  const qy = (Math.round(y * 4) + 32768) & 0xffff;
  return (qx << 16) | qy;
}

function readPaletteFromTokens(): TopoPalette {
  const style = getComputedStyle(document.documentElement);
  const minor = style.getPropertyValue("--topo-minor").trim();
  const ridge = style.getPropertyValue("--topo-ridge").trim();
  const major = style.getPropertyValue("--topo-major").trim();
  if (minor && ridge && major) {
    return { minor, ridge, major };
  }
  const dark = document.documentElement.dataset.theme === "dark";
  return dark
    ? {
        minor: "rgba(255, 255, 255, 0.08)",
        ridge: "rgba(255, 255, 255, 0.13)",
        major: "rgba(255, 255, 255, 0.22)",
      }
    : {
        minor: "rgba(0, 0, 0, 0.08)",
        ridge: "rgba(0, 0, 0, 0.13)",
        major: "rgba(0, 0, 0, 0.21)",
      };
}

/**
 * 清理 Marching Squares 交点中过近的冗余顶点，消除细小锯齿与急折角
 */
function simplifyChain(pts: number[], closed: boolean, minDist: number): number[] {
  const count = pts.length >> 1;
  if (count <= 3) return pts;

  const minD2 = minDist * minDist;
  const out: number[] = [pts[0], pts[1]];
  let lx = pts[0];
  let ly = pts[1];
  const limit = closed ? count - 1 : count;

  for (let i = 1; i < limit; i++) {
    const x = pts[i << 1];
    const y = pts[(i << 1) + 1];
    const dx = x - lx;
    const dy = y - ly;
    if (dx * dx + dy * dy >= minD2 || (!closed && i === limit - 1)) {
      out.push(x, y);
      lx = x;
      ly = y;
    }
  }

  if (closed && out.length >= 6) {
    // 若首尾过近则合并末点，保持环点间距均匀
    const dx = out[out.length - 2] - out[0];
    const dy = out[out.length - 1] - out[1];
    if (dx * dx + dy * dy < minD2 * 0.6) {
      out.length -= 2;
    }
  }

  return out;
}

/**
 * 多轮加权平滑（[0.25, 0.5, 0.25] 低通滤波），使等高线曲率连续圆润
 */
function smoothChain(pts: number[], closed: boolean, passes: number): number[] {
  const count = pts.length >> 1;
  if (count < 4) return pts;

  let src = pts;
  let dst = new Array<number>(pts.length);

  for (let pass = 0; pass < passes; pass++) {
    if (closed) {
      for (let i = 0; i < count; i++) {
        const pi = ((i - 1 + count) % count) << 1;
        const ci = i << 1;
        const ni = ((i + 1) % count) << 1;
        dst[ci] = src[pi] * 0.25 + src[ci] * 0.5 + src[ni] * 0.25;
        dst[ci + 1] = src[pi + 1] * 0.25 + src[ci + 1] * 0.5 + src[ni + 1] * 0.25;
      }
    } else {
      dst[0] = src[0];
      dst[1] = src[1];
      for (let i = 1; i < count - 1; i++) {
        const pi = (i - 1) << 1;
        const ci = i << 1;
        const ni = (i + 1) << 1;
        dst[ci] = src[pi] * 0.25 + src[ci] * 0.5 + src[ni] * 0.25;
        dst[ci + 1] = src[pi + 1] * 0.25 + src[ci + 1] * 0.5 + src[ni + 1] * 0.25;
      }
      const last = (count - 1) << 1;
      dst[last] = src[last];
      dst[last + 1] = src[last + 1];
    }
    const tmp = src;
    src = dst;
    dst = tmp;
  }

  return src;
}

/**
 * 计算闭合环边界框最大跨度，过滤掉零碎的“芝麻小圈”
 */
function chainSpan(pts: number[]): number {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i];
    const y = pts[i + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return Math.max(maxX - minX, maxY - minY);
}

export function mountTopoCanvas(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const canHover = window.matchMedia("(hover: hover)").matches;

  let palette = readPaletteFromTokens();
  let width = 0;
  let height = 0;
  let cols = 0;
  let rows = 0;
  let step = 8;
  let field = new Float32Array(0);
  // 静态宽幅地形隆起在尺寸变化时预计算，避免每帧重复执行 Math.exp
  let baseBump = new Float32Array(0);

  // 复用每层渲染缓冲，降低高频 Minor GC 压力
  const segments: number[] = [];
  const adj = new Map<number, number[]>();
  let used = new Uint8Array(2048);

  const pointer = {
    x: -999,
    y: -999,
    tx: -999,
    ty: -999,
    strength: 0,
    targetStrength: 0,
  };

  // 触屏轻点涟漪状态（自然衰减）
  const touchRipple = { x: -999, y: -999, strength: 0 };

  let phase = 1.4;
  let visible = true;
  let rafId = 0;
  let lastTime = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    width = rect.width;
    height = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

    step = width < 560 ? 7 : 8;
    cols = Math.ceil(width / step) + 2;
    rows = Math.ceil(height / step) + 2;
    field = new Float32Array(cols * rows);
    baseBump = new Float32Array(cols * rows);

    // 宽阔舒缓的双主峰高斯分布，配合细密高程切片形成舒展圆润的层叠环线
    const invW1 = 1 / (width * 0.38);
    const invH1 = 1 / (height * 0.80);
    const invW2 = 1 / (width * 0.35);
    const invH2 = 1 / (height * 0.84);
    const midX1 = width * 0.26;
    const midY1 = height * 0.36;
    const midX2 = width * 0.74;
    const midY2 = height * 0.44;

    for (let r = 0; r < rows; r++) {
      const y = r * step;
      const cy1 = (y - midY1) * invH1;
      const cy2 = (y - midY2) * invH2;
      const cy1Sq = cy1 * cy1;
      const cy2Sq = cy2 * cy2;
      const rowOff = r * cols;
      for (let c = 0; c < cols; c++) {
        const x = c * step;
        const cx1 = (x - midX1) * invW1;
        const cx2 = (x - midX2) * invW2;
        baseBump[rowOff + c] =
          0.34 * Math.exp(-(cx1 * cx1 + cy1Sq)) +
          0.30 * Math.exp(-(cx2 * cx2 + cy2Sq));
      }
    }
  }

  function sampleField(t: number) {
    // 保持低频圆润主波形，仅极弱叠加次波，避免毛躁与急弯
    const scaleX = width < 560 ? 0.0040 : 0.0027;
    const scaleY = 0.0038;
    const hasPointer = pointer.strength > 0.002;
    const hasRipple = touchRipple.strength > 0.004;
    // 更宽阔柔和的交互影响半径，避免指针处产生尖锐凸起
    const invR2 = 1 / (175 * 175);
    const tA = t * 0.28;
    const tB = -t * 0.14;
    const tC = -t * 0.16 + 11.3;
    const tD = t * 0.11 + 5.7;

    for (let r = 0; r < rows; r++) {
      const y = r * step;
      const ny = y * scaleY;
      const ny2 = ny * 1.65 + tD;
      const rowOff = r * cols;
      const pDy = y - pointer.y;
      const pDy2 = pDy * pDy;
      const rDy = y - touchRipple.y;
      const rDy2 = rDy * rDy;

      for (let c = 0; c < cols; c++) {
        const x = c * step;
        const nx = x * scaleX;
        const idx = rowOff + c;
        let v =
          noise2d(nx + tA, ny + tB) * 0.86 +
          noise2d(nx * 1.65 + tC, ny2) * 0.12 +
          baseBump[idx];

        if (hasPointer) {
          const dx = x - pointer.x;
          const d2 = dx * dx + pDy2;
          if (d2 < 220000) {
            v += 0.24 * pointer.strength * Math.exp(-d2 * invR2);
          }
        }

        if (hasRipple) {
          const dx = x - touchRipple.x;
          const d2 = dx * dx + rDy2;
          if (d2 < 190000) {
            v += 0.24 * touchRipple.strength * Math.exp(-d2 * invR2);
          }
        }

        field[idx] = v;
      }
    }
  }

  function stitchAndStroke() {
    const n = segments.length >> 2;
    if (n === 0) return;

    adj.clear();
    for (let i = 0; i < n; i++) {
      const base = i << 2;
      const k1 = packKey(segments[base], segments[base + 1]);
      const k2 = packKey(segments[base + 2], segments[base + 3]);
      let l1 = adj.get(k1);
      if (!l1) {
        l1 = [];
        adj.set(k1, l1);
      }
      l1.push(i);
      let l2 = adj.get(k2);
      if (!l2) {
        l2 = [];
        adj.set(k2, l2);
      }
      l2.push(i);
    }

    if (used.length < n) {
      used = new Uint8Array(Math.max(n, used.length * 2));
    } else {
      used.fill(0, 0, n);
    }

    const extendChain = (pts: number[]) => {
      for (;;) {
        const ex = pts[pts.length - 2];
        const ey = pts[pts.length - 1];
        const endKey = packKey(ex, ey);
        const cand = adj.get(endKey);
        if (!cand) break;
        let found = false;
        for (let j = 0; j < cand.length; j++) {
          const si = cand[j];
          if (used[si]) continue;
          used[si] = 1;
          const base = si << 2;
          const ax = segments[base];
          const ay = segments[base + 1];
          const bx = segments[base + 2];
          const by = segments[base + 3];
          if (packKey(ax, ay) === endKey) {
            pts.push(bx, by);
          } else {
            pts.push(ax, ay);
          }
          found = true;
          break;
        }
        if (!found) break;
      }
    };

    const reversePoints = (pts: number[]) => {
      let lo = 0;
      let hi = pts.length - 2;
      while (lo < hi) {
        const tx = pts[lo];
        const ty = pts[lo + 1];
        pts[lo] = pts[hi];
        pts[lo + 1] = pts[hi + 1];
        pts[hi] = tx;
        pts[hi + 1] = ty;
        lo += 2;
        hi -= 2;
      }
    };

    ctx!.beginPath();

    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      used[i] = 1;

      const base = i << 2;
      const raw = [segments[base], segments[base + 1], segments[base + 2], segments[base + 3]];

      extendChain(raw);
      reversePoints(raw);
      extendChain(raw);

      const rawCount = raw.length >> 1;
      if (rawCount < 2) continue;

      const closed =
        rawCount >= 4 &&
        Math.hypot(raw[0] - raw[raw.length - 2], raw[1] - raw[raw.length - 1]) < 1.2;

      // 过滤过小的孤立碎圈，保持画面舒朗大气
      if (closed && chainSpan(raw) < 34) continue;

      const clean = simplifyChain(raw, closed, step * 0.55);
      const pts = smoothChain(clean, closed, 3);
      const count = pts.length >> 1;
      if (count < 2) continue;

      if (closed && count >= 3) {
        const lastIdx = (count - 1) << 1;
        ctx!.moveTo((pts[lastIdx] + pts[0]) * 0.5, (pts[lastIdx + 1] + pts[1]) * 0.5);
        for (let k = 0; k < count; k++) {
          const ci = k << 1;
          const ni = ((k + 1) % count) << 1;
          const cx = pts[ci];
          const cy = pts[ci + 1];
          ctx!.quadraticCurveTo(cx, cy, (cx + pts[ni]) * 0.5, (cy + pts[ni + 1]) * 0.5);
        }
        ctx!.closePath();
      } else {
        ctx!.moveTo(pts[0], pts[1]);
        if (count === 2) {
          ctx!.lineTo(pts[2], pts[3]);
        } else {
          for (let k = 1; k < count - 1; k++) {
            const ci = k << 1;
            const ni = (k + 1) << 1;
            const cx = pts[ci];
            const cy = pts[ci + 1];
            ctx!.quadraticCurveTo(cx, cy, (cx + pts[ni]) * 0.5, (cy + pts[ni + 1]) * 0.5);
          }
          ctx!.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
        }
      }
    }

    ctx!.stroke();
  }

  function draw() {
    if (width === 0 || height === 0) return;
    ctx!.clearRect(0, 0, width, height);
    sampleField(phase);

    ctx!.lineCap = "round";
    ctx!.lineJoin = "round";

    for (let li = 0; li < LEVELS.length; li++) {
      const level = LEVELS[li];
      // 每 4 层一条主等高线、错落配次脊线，增强同心层次韵律
      const isAccentMajor = li % 4 === 2;
      const isRidge = li % 2 === 0 && !isAccentMajor;

      ctx!.strokeStyle = isAccentMajor
        ? palette.major
        : isRidge
          ? palette.ridge
          : palette.minor;
      ctx!.lineWidth = isAccentMajor ? 1.05 : isRidge ? 0.82 : 0.65;

      segments.length = 0;

      for (let r = 0; r < rows - 1; r++) {
        const y0 = r * step;
        const y1 = y0 + step;
        const row0 = r * cols;
        const row1 = row0 + cols;

        for (let c = 0; c < cols - 1; c++) {
          const tl = field[row0 + c];
          const tr = field[row0 + c + 1];
          const br = field[row1 + c + 1];
          const bl = field[row1 + c];

          const state =
            (tl > level ? 8 : 0) |
            (tr > level ? 4 : 0) |
            (br > level ? 2 : 0) |
            (bl > level ? 1 : 0);

          if (state === 0 || state === 15) continue;

          const x0 = c * step;
          const x1 = x0 + step;
          const segs = MS_TABLE[state];

          for (let s = 0; s < segs.length; s++) {
            const [eA, eB] = segs[s];
            let ax = 0;
            let ay = 0;
            let bx = 0;
            let by = 0;

            if (eA === 0) {
              ax = x0 + ((level - tl) / (tr - tl || 1e-6)) * step;
              ay = y0;
            } else if (eA === 1) {
              ax = x1;
              ay = y0 + ((level - tr) / (br - tr || 1e-6)) * step;
            } else if (eA === 2) {
              ax = x0 + ((level - bl) / (br - bl || 1e-6)) * step;
              ay = y1;
            } else {
              ax = x0;
              ay = y0 + ((level - tl) / (bl - tl || 1e-6)) * step;
            }

            if (eB === 0) {
              bx = x0 + ((level - tl) / (tr - tl || 1e-6)) * step;
              by = y0;
            } else if (eB === 1) {
              bx = x1;
              by = y0 + ((level - tr) / (br - tr || 1e-6)) * step;
            } else if (eB === 2) {
              bx = x0 + ((level - bl) / (br - bl || 1e-6)) * step;
              by = y1;
            } else {
              bx = x0;
              by = y0 + ((level - tl) / (bl - tl || 1e-6)) * step;
            }

            segments.push(ax, ay, bx, by);
          }
        }
      }

      stitchAndStroke();
    }
  }

  function isInteracting(): boolean {
    return (
      pointer.targetStrength > 0.01 ||
      pointer.strength > 0.015 ||
      touchRipple.strength > 0.01
    );
  }

  function tick(now: number) {
    rafId = 0;
    if (!visible || document.hidden) return;

    const frameInterval = isInteracting() ? ACTIVE_FRAME_MS : IDLE_FRAME_MS;
    if (now - lastTime >= frameInterval) {
      const dt = Math.min((now - (lastTime || now)) / 1000, 0.12);
      lastTime = now;
      phase += dt * 0.07;

      const damp = Math.min(dt * 3.2, 0.3);
      pointer.strength += (pointer.targetStrength - pointer.strength) * damp;
      if (pointer.strength < 0.001 && pointer.targetStrength === 0) {
        pointer.strength = 0;
      }
      if (pointer.targetStrength > 0) {
        const follow = Math.min(dt * 4.5, 0.36);
        pointer.x += (pointer.tx - pointer.x) * follow;
        pointer.y += (pointer.ty - pointer.y) * follow;
      }

      if (touchRipple.strength > 0.004) {
        touchRipple.strength *= Math.exp(-dt * 2.0);
      } else {
        touchRipple.strength = 0;
      }

      draw();
    }

    rafId = window.requestAnimationFrame(tick);
  }

  function start() {
    if (reduceMotion.matches) {
      draw();
      return;
    }
    if (!rafId && visible && !document.hidden) {
      lastTime = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function stop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  // 桌面端：全页指针移动轻柔呼应顶部地形，进入画布区域后增强局部隆起
  const onPointerMove = (ev: PointerEvent) => {
    if (reduceMotion.matches || ev.pointerType === "touch") return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const rx = ev.clientX - rect.left;
    const ry = ev.clientY - rect.top;
    const inside = ry >= 0 && ry <= rect.height;

    pointer.tx = Math.max(0, Math.min(rect.width, rx));
    pointer.ty = inside ? ry : rect.height * 0.72;
    if (pointer.strength < 0.01) {
      pointer.x = pointer.tx;
      pointer.y = pointer.ty;
    }
    pointer.targetStrength = inside ? 1 : 0.24;
  };

  const onDocumentLeave = () => {
    pointer.targetStrength = 0;
  };

  // 触屏端：轻点画布区域触发柔和涟漪并自然衰减
  const onTouchDown = (ev: PointerEvent) => {
    if (reduceMotion.matches || ev.pointerType === "mouse") return;
    const rect = canvas.getBoundingClientRect();
    touchRipple.x = ev.clientX - rect.left;
    touchRipple.y = ev.clientY - rect.top;
    touchRipple.strength = 0.95;
    start();
  };

  const container = canvas.parentElement;
  if (canHover) {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onDocumentLeave);
  }
  container?.addEventListener("pointerdown", onTouchDown, { passive: true });

  const ro = new ResizeObserver(() => {
    resize();
    draw();
  });
  ro.observe(canvas);

  const io = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? true;
    if (visible) start();
    else stop();
  });
  io.observe(canvas);

  const stopThemeWatch = watchTheme(() => {
    palette = readPaletteFromTokens();
    draw();
  });

  const onVisibilityChange = () => {
    if (document.hidden) stop();
    else start();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  const onReduceMotionChange = () => {
    if (reduceMotion.matches) {
      stop();
      pointer.strength = 0;
      pointer.targetStrength = 0;
      touchRipple.strength = 0;
      draw();
    } else {
      start();
    }
  };
  reduceMotion.addEventListener("change", onReduceMotionChange);

  resize();
  draw();
  start();

  return () => {
    stop();
    if (canHover) {
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onDocumentLeave);
    }
    container?.removeEventListener("pointerdown", onTouchDown);
    ro.disconnect();
    io.disconnect();
    stopThemeWatch();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    reduceMotion.removeEventListener("change", onReduceMotionChange);
  };
}
