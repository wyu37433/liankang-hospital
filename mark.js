// Orthographic projection of a solid heart. Draw sections back to front,
// rounding the perimeter near the two faces. All distances are in logo units.
const heart = new Path2D(
  "M0 22C-4 18 -24 5 -24 -8C-24 -22 -8 -27 0 -16C8 -27 24 -22 24 -8C24 5 4 18 0 22Z",
);
export const phase = (t, start, end) =>
  Math.max(0, Math.min(1, (t - start) / (end - start)));
export const ease = (x) => x * x * (3 - 2 * x);

function solid(ctx, turn, pitch, depth) {
  const cos = Math.cos(turn),
    sin = Math.sin(turn);
  const up = Math.cos(pitch),
    down = Math.sin(pitch);
  const count = Math.ceil(10 + depth * 5 * (Math.abs(sin) + Math.abs(down)));
  for (let i = 0; i <= count; ++i) {
    const z = ((2 * i) / count - 1) * (cos >= 0 ? 1 : -1);
    const rim = phase(Math.abs(z), 0.59, 1);
    const r = 1 - 0.09 * (1 - Math.sqrt(1 - rim * rim));
    ctx.save();
    ctx.transform(
      (Math.abs(cos) < 0.025 ? 0.025 : cos) * r,
      down * sin * r,
      0,
      up * r,
      sin * z * depth,
      -down * cos * z * depth,
    );
    const light = ctx.createLinearGradient(-10, -22, 12, 22);
    const facing = Math.abs(cos);
    const level =
      i === count
        ? 0.64 + 0.36 * facing
        : 0.54 + 0.23 * (i / count) + 0.2 * rim;
    const color = (a, b, c) =>
      "rgb(" + [a, b, c].map((v) => Math.round(v * level)).join(",") + ")";
    light.addColorStop(0, color(87, 245, 193));
    light.addColorStop(0.42, color(13, 208, 163));
    light.addColorStop(1, color(0, 157, 138));
    ctx.fillStyle = light;
    ctx.fill(heart);
    ctx.restore();
  }
}

// Drop at 410 ms, take one spinning leap, land at 1080 ms, then
// let the white heart inside the original hospital logo take over.
export function drawHeart(ctx, t) {
  const w = ctx.canvas.width;
  ctx.clearRect(0, 0, w, w);
  if (t > 1.48) return;
  const drop = phase(t, 0, 0.41);
  const jump = phase(t, 0.41, 1.08);
  const rise = 4 * jump * (1 - jump);
  const settle = phase(t, 1.08, 1.38);
  const spin = ease(phase(t, 0.38, 1.1));
  const open = ease(phase(t, 1.1, 1.47));
  const pulse = (at, span) => Math.exp(-(((t - at) / span) ** 2));
  const squash =
    0.21 * pulse(0.425, 0.054) +
    0.16 * pulse(1.09, 0.052) -
    0.09 * pulse(0.56, 0.083);
  const y =
    12 - 49 * (1 - drop * drop) - 35 * rise - 12 * ease(settle) + 4 * squash;
  const scale = (0.41 + 0.59 * ease(phase(t, 0, 0.24))) * (1 - 0.72 * open);
  ctx.save();
  ctx.translate(w / 2, w / 2);
  ctx.scale(w / 152, w / 152);
  ctx.translate(0, y);
  ctx.rotate(-0.18 * (1 - drop) + 0.12 * Math.sin(spin * Math.PI * 2));
  ctx.scale(scale * (1 + squash), scale * (1 - squash));
  const turn = -0.74 * (1 - drop) + Math.PI * 2 * spin;
  ctx.canvas.style.opacity = 1 - ease(phase(t, 1.255, 1.41));
  solid(ctx, turn, -0.15 * (1 - drop) + 0.31 * rise, 5.5);
  ctx.restore();
}
