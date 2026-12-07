type Ring = { h: number; radius: number };
type Vertex = { x: number; y: number; depth: number; h: number; turn: number };
export const hatCameraTilt = 0.22;
export const hatDepthRatio = 0.91;

export function hatBrimSpan(depth: number, folded: boolean) {
  return { bottom: folded ? 0 : -depth, top: folded ? depth : 0 };
}

/** Orthographic projection of the actual ring surface. The separate cuff
 * uses the same depth buffer as the body, so a fold can occlude colourwork. */
export function projectHatSurface(
  width: number,
  height: number,
  scale: number,
  origin: number,
  body: readonly Ring[],
  brim: readonly Ring[],
  depthRatio = hatDepthRatio,
  tilt = hatCameraTilt,
  sides = 128,
) {
  const count = width * height;
  const depth = new Float32Array(count).fill(-Infinity);
  const heights = new Float32Array(count);
  const turns = new Float32Array(count);
  const zones = new Uint8Array(count);
  const sin = Math.sin(tilt),
    cos = Math.cos(tilt);
  function ringAt(ring: Ring) {
    return Array.from({ length: sides + 1 }, (_, i): Vertex => {
      const turn = i / sides;
      const angle = turn * Math.PI * 2;
      const z = ring.radius * Math.cos(angle) * depthRatio;
      return {
        x: width / 2 + scale * ring.radius * Math.sin(angle),
        y: origin + scale * (z * sin - ring.h * cos),
        depth: z * cos + ring.h * sin,
        h: ring.h,
        turn,
      };
    });
  }
  function triangle(a: Vertex, b: Vertex, c: Vertex, zone: number) {
    const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (Math.abs(area) < 1e-8) return;
    for (
      let y = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
      y < Math.min(height, Math.ceil(Math.max(a.y, b.y, c.y)));
      y++
    )
      for (
        let x = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
        x < Math.min(width, Math.ceil(Math.max(a.x, b.x, c.x)));
        x++
      ) {
        const dx = x + 0.5 - a.x,
          dy = y + 0.5 - a.y;
        const u = (dx * (c.y - a.y) - dy * (c.x - a.x)) / area;
        const v = ((b.x - a.x) * dy - (b.y - a.y) * dx) / area;
        const w = 1 - u - v;
        if (Math.min(u, v, w) < -1e-8) continue;
        const i = y * width + x;
        const d = a.depth * w + b.depth * u + c.depth * v;
        if (d <= depth[i]) continue;
        depth[i] = d;
        heights[i] = a.h * w + b.h * u + c.h * v;
        turns[i] = a.turn * w + b.turn * u + c.turn * v;
        zones[i] = zone;
      }
  }
  function surface(rings: readonly Ring[], zone: number) {
    if (!rings.length) return;
    let low = ringAt(rings[0]);
    for (const ring of rings.slice(1)) {
      const high = ringAt(ring);
      for (let i = 0; i < sides; i++) {
        triangle(low[i], low[i + 1], high[i], zone);
        triangle(low[i + 1], high[i + 1], high[i], zone);
      }
      low = high;
    }
  }
  surface(body, 1);
  surface(brim, 2);
  return { heights, turns, zones };
}
