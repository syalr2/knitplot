const tileSize = 64;
const stride = 4;

export function saveStitchBounds(
  bounds: Float32Array,
  id: number,
  x: number,
  y: number,
  radius: number,
) {
  const i = id * stride;
  bounds[i] = Math.floor(x - radius);
  bounds[i + 1] = Math.floor(y - radius);
  bounds[i + 2] = Math.ceil(x + radius);
  bounds[i + 3] = Math.ceil(y + radius);
}

/** Integer-pixel tiles let us copy the untouched frame exactly as rendered. */
export function previewDamage(
  width: number,
  height: number,
  bounds: Float32Array,
) {
  const columns = Math.ceil(width / tileSize);
  const rows = Math.ceil(height / tileSize);
  const dirty = new Set<number>();

  function visit(id: number, mark: boolean) {
    const i = id * stride;
    const left = Math.max(0, Math.floor(bounds[i] / tileSize));
    const top = Math.max(0, Math.floor(bounds[i + 1] / tileSize));
    const right = Math.min(columns - 1, Math.floor(bounds[i + 2] / tileSize));
    const bottom = Math.min(rows - 1, Math.floor(bounds[i + 3] / tileSize));
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const tile = y * columns + x;
        if (mark) dirty.add(tile);
        else if (dirty.has(tile)) return true;
      }
    return false;
  }

  return {
    add: (id: number) => visit(id, true),
    touches: (id: number) => visit(id, false),
    get usePartial() {
      return dirty.size < columns * rows * 0.45;
    },
    get small() {
      return dirty.size <= 64;
    },
    clip(ctx: CanvasRenderingContext2D) {
      ctx.beginPath();
      for (const tile of dirty)
        ctx.rect(
          (tile % columns) * tileSize,
          Math.floor(tile / columns) * tileSize,
          tileSize,
          tileSize,
        );
      ctx.clip();
    },
    copy(
      source: HTMLCanvasElement,
      ctx: CanvasRenderingContext2D,
      rotated = false,
    ) {
      ctx.save();
      if (rotated) ctx.setTransform(-1, 0, 0, -1, width, height);
      for (const tile of dirty) {
        const x = (tile % columns) * tileSize;
        const y = Math.floor(tile / columns) * tileSize;
        const w = Math.min(tileSize, width - x);
        const h = Math.min(tileSize, height - y);
        ctx.clearRect(x, y, w, h);
        ctx.drawImage(source, x, y, w, h, x, y, w, h);
      }
      ctx.restore();
    },
  };
}
