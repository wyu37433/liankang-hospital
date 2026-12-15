// Browser interpretation of the LeWitt Lines preview by @21st.
// The four fields are drawn in logical pixels, with a mint knockout behind the title.
const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (t) => t * t * (3 - 2 * t);
export const transitionMs = 980;

// Coordinates on the diagonals are intersections with the rectangle edges.
// This keeps the spacing perpendicular to each line consistent in portrait.
function field(ctx, x, y, w, h, dir, spacing, weight, time, color) {
  const step = dir < 2 ? spacing : spacing * Math.SQRT2;
  const extent = dir === 0 ? w : dir === 1 ? h : w + h;
  const count = Math.max(1, Math.floor(extent / step));
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const ratio = (i + 0.5) / count,
      p = extent * ratio;
    // Each stroke has a slightly different start, fixed from frame to frame.
    const wave = ((i * 73 + dir * 17) % 101) / 101;
    const offset = dir * 31 + ratio * 97 + wave * 35;
    const end = ease(clamp((time + 60 - offset) / 231));
    const start = ease(clamp((time - 666 - offset * 0.52) / 193));
    if (end <= start) continue;
    let ax, ay, bx, by;
    if (dir === 0) {
      ax = bx = p;
      ay = 0;
      by = h;
    }
    if (dir === 1) {
      ax = 0;
      bx = w;
      ay = by = p;
    }
    if (dir >= 2) {
      ax = Math.max(0, p - h);
      ay = p - ax;
      bx = Math.min(w, p);
      by = p - bx;
      if (dir === 3) {
        ay = h - ay;
        by = h - by;
      }
    }
    const dx = bx - ax,
      dy = by - ay;
    ctx.moveTo(ax + start * dx, ay + start * dy);
    ctx.lineTo(ax + end * dx, ay + end * dy);
  }
  ctx.stroke();
  ctx.restore();
}

export function sizePaper(canvas, width, height, dpr) {
  const scale = Math.min(2, dpr, Math.sqrt(4200000 / (width * height)));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  // Resolve the hospital theme once per size, outside the animation loop.
  const styles = getComputedStyle(canvas);
  const ink = styles.getPropertyValue("--brand-ink").trim();
  const accent = styles.getPropertyValue("--teal").trim();
  const lines = ctx.createLinearGradient(0, 0, width, height);
  lines.addColorStop(0, ink);
  lines.addColorStop(1, accent);
  const paper = ctx.createLinearGradient(0, 0, width, height * 0.3);
  paper.addColorStop(0, "#f8fffd");
  paper.addColorStop(0.5, styles.backgroundColor);
  paper.addColorStop(1, styles.getPropertyValue("--hero-mint").trim());
  return { ctx, ink, accent, paper, lines };
}

export function drawPaper({ ctx, ink, accent, paper, lines }, w, h, title, time) {
  const spacing = Math.max(3.45, Math.min(9, w / 180));
  const weight = Math.max(0.89, spacing * 0.205);
  const gap = spacing * 0.93;
  const border = Math.min(h * 0.105, Math.max(46, h * 0.074));
  const top = Math.min(h * 0.065, border * 0.67);
  const col = (w - gap) / 2,
    row = (h - top - border - gap) / 2;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalAlpha = 0.62;
  for (let i = 0; i < 4; i++) {
    field(
      ctx,
      (i % 2) * (col + gap),
      top + (i >> 1) * (row + gap),
      col,
      row,
      i,
      spacing,
      weight,
      time,
      i === 3 ? accent : lines,
    );
  }

  ctx.restore();
  const family =
    '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  ctx.font = "700 100px " + family;
  const nominal = ctx.measureText(title).width;
  const size = Math.min(
    w * 0.247,
    h * 0.34,
    (100 * w * 0.83) / Math.max(nominal, 1),
  );
  ctx.font = "700 " + size + "px " + family;
  const metrics = ctx.measureText(title);
  const baseline =
    top +
    row +
    gap / 2 +
    (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
  const left = (w - metrics.width) / 2;
  // Keep a light gap between the dark type and the moving hatch marks.
  const contour =
    ease(clamp((time - 205) / 180)) * (1 - ease(clamp((time - 678) / 143)));
  ctx.lineWidth = Math.max(2, size * 0.035);
  ctx.lineJoin = "round";
  ctx.strokeStyle = paper;
  ctx.fillStyle = paper;
  ctx.strokeText(title, left, baseline);
  ctx.fillText(title, left, baseline);
  ctx.save();
  ctx.globalAlpha = contour;
  ctx.fillStyle = ink;
  ctx.fillText(title, left, baseline);
  ctx.restore();

  // Small four-way print key and an imprint along the lower edge.
  const key = Math.min(17, border * 0.205),
    x = Math.max(12, w * 0.018),
    y = h - border * 0.5;
  ctx.save();
  ctx.globalAlpha =
    ease(clamp((time - 265) / 185)) * (1 - ease(clamp((time - 645) / 160)));
  ctx.fillStyle = ink;
  ctx.save();
  ctx.globalAlpha *= 0.2;
  ctx.fillRect(0, h - border + gap, w, 0.7);
  ctx.restore();
  for (let i = 0; i < 4; i++)
    field(
      ctx,
      x + (i % 2) * (key + 2),
      y - key - 1 + (i >> 1) * (key + 2),
      key,
      key,
      i,
      key / 4,
      0.7,
      530,
      i === 3 ? accent : ink,
    );
  ctx.font =
    "500 " +
    Math.max(10, Math.min(15, border * 0.215)) +
    "px ui-monospace, Menlo, monospace";
  ctx.textBaseline = "middle";
  ctx.fillStyle = ink;
  ctx.fillText(
    "链康医院  /  LIANKANG HOSPITAL",
    x + key * 2 + 13,
    y + 1,
    w - 2 * x - key * 2 - 13,
  );
  ctx.restore();
}
