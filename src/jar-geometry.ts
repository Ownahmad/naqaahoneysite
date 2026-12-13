import { BufferAttribute, BufferGeometry, LatheGeometry, Vector2, type WebGLRenderer } from 'three';

type Profile = [number, number][];
type Shape = { profile: Profile; height: number; radius: number };

// Keep corners (lid, paper folds, shoulders) and drop near-collinear points on long glass walls.
// The retained indices also identify the original rows of the unwrapped product photo.
function outlineRows(profile: Profile, tolerance: number) {
  const rows = [0];
  function append(start: number, end: number) {
    const [x, y] = profile[start];
    const dx = profile[end][0] - x, dy = profile[end][1] - y;
    let max = tolerance * Math.hypot(dx, dy), split = -1;
    for (let i = start + 1; i < end; i++) {
      const d = Math.abs((profile[i][0] - x) * dy - (profile[i][1] - y) * dx);
      if (d > max) { max = d; split = i; }
    }
    if (split === -1) rows.push(end);
    else { append(start, split); append(split, end); }
  }
  append(0, profile.length - 1);
  return rows;
}

export function jarSurface(model: Shape, hasTop: boolean, detail: boolean) {
  const scale = 2 / model.height;
  const widest = model.radius * scale;
  const rows = outlineRows(model.profile, model.height * (detail ? 0.00085 : 0.00175));
  const points = rows.map(i => {
    const [r, y] = model.profile[i];
    return new Vector2(Math.max(0.002, r * scale), y * scale - (detail ? 1 : 0));
  });
  const topRadius = points[points.length - 1].x;
  const lathe = new LatheGeometry(points, detail ? 96 : 64);
  const wrapUV = lathe.getAttribute('uv');
  for (let i = 0; i < wrapUV.count; i++) wrapUV.setY(i, rows[i % rows.length] / (model.profile.length - 1));
  const result = { lathe, widest, topRadius, bottomRadius: points[0].x };
  if (!hasTop) return { ...result, overlay: null };

  // Only the upward-facing triangles need the top photo. Share positions with the body.
  const position = lathe.getAttribute('position'), normal = lathe.getAttribute('normal');
  const uv = new Float32Array(position.count * 2), colour = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = 0.5 + position.getX(i) / (2 * widest);
    uv[i * 2 + 1] = 0.5 - position.getZ(i) / (2 * widest);
    const nearTop = position.getY(i) > (detail ? 0.9 : 1.9) && Math.hypot(position.getX(i), position.getZ(i)) < topRadius * 1.5;
    const up = nearTop ? 1 : Math.min(1, Math.max(0, (normal.getY(i) - 0.35) / 0.4));
    colour.set([1, 1, 1, up * up * (3 - 2 * up)], i * 4);
  }
  const faces = lathe.index!.array, visible: number[] = [];
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i], b = faces[i + 1], c = faces[i + 2];
    if (colour[4 * a + 3] || colour[4 * b + 3] || colour[4 * c + 3]) visible.push(a, b, c);
  }
  const overlay = new BufferGeometry();
  overlay.setIndex(visible);
  overlay.setAttribute('position', position);
  overlay.setAttribute('uv', new BufferAttribute(uv, 2));
  overlay.setAttribute('color', new BufferAttribute(colour, 4));
  return { ...result, overlay };
}

const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
export const saveData = !!device.connection?.saveData;
export const modestDevice = (device.deviceMemory ?? 8) <= 3 || (device.hardwareConcurrency || 8) <= 4;

// Adapt only the drawing buffer. CSS size, texture detail and gesture coordinates don't change.
export function renderQuality(renderer: WebGLRenderer, desktopScale = 1) {
  const phone = matchMedia('(max-width: 899px), (pointer: coarse)').matches;
  const ceiling = Math.max(1, Math.min(devicePixelRatio * (phone ? 1 : desktopScale), modestDevice ? 1.5 : phone ? 2 : 2.5));
  let ratio = ceiling, previous = 0, samples = 0, late = 0, stable = 0;
  renderer.setPixelRatio(ratio);
  return (now: number) => {
    const gap = now - previous;
    previous = now;
    if (gap <= 0 || gap > 150) return; // a sleeping scene is not a slow frame
    if (gap > 22) late++;
    if (++samples < 32) return;
    stable = late <= 1 ? stable + 1 : 0;
    const next = late >= 8 ? Math.max(1, ratio - 0.25) : stable >= 5 ? Math.min(ceiling, ratio + 0.25) : ratio;
    if (next !== ratio) {
      ratio = next;
      stable = 0;
      renderer.setPixelRatio(ratio);
    }
    samples = late = 0;
  };
}
