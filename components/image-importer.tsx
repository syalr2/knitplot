"use client";

import {
  ChangeEvent,
  PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  cellAspectRatio,
  ChartDocument,
  MAX_CHART_ROWS,
  MAX_CHART_STITCHES,
  PaletteColor,
} from "@/lib/chart";
import { MAX_PALETTE_COLOURS } from "@/lib/palette-colours";
import {
  refineImageImport,
  type ImportResult,
  type PaletteEdit,
} from "@/lib/image-import-refinement";
import { ConnectedKnitPreview } from "./connected-knit-preview";

const IMAGE_COLOUR_COUNTS = Array.from(
  { length: MAX_PALETTE_COLOURS - 1 },
  (_, index) => index + 2,
);

export type FitMode = "cover" | "contain";
export type ColorCountChoice = number | { min: number; max: number };
type SizeMode = "current" | "image";
type PaletteMode = "image" | "existing";
type Rgb = [number, number, number];
type ColourDistance = (first: Rgb, second: Rgb) => number;
export type CropPosition = { x: number; y: number };

type Props = {
  document: ChartDocument;
  onImport: (palette: PaletteColor[], cells: string[][]) => void;
};

function distanceSquared(first: Rgb, second: Rgb) {
  const red = first[0] - second[0];
  const green = first[1] - second[1];
  const blue = first[2] - second[2];
  return red * red + green * green + blue * blue;
}

// Weight colour differences by visual sensitivity, without converting every
// stitch into another colour space on every clustering pass.
function perceivedDistance(first: Rgb, second: Rgb) {
  const redMean = (first[0] + second[0]) / 2;
  const red = first[0] - second[0];
  const green = first[1] - second[1];
  const blue = first[2] - second[2];
  return (
    (2 + redMean / 256) * red ** 2 +
    4 * green ** 2 +
    (2 + (255 - redMean) / 256) * blue ** 2
  );
}

function rgbToHex([red, green, blue]: Rgb) {
  return `#${[red, green, blue]
    .map((channel) =>
      Math.max(0, Math.min(255, Math.round(channel)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function hexToRgb(hex: string): Rgb {
  const value = hex.replace("#", "");
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function chooseStartingCenters(
  samples: Rgb[],
  count: number,
  locked: Rgb[],
  distance: ColourDistance,
) {
  const buckets = new Map<
    string,
    { count: number; red: number; green: number; blue: number }
  >();

  for (const [red, green, blue] of samples) {
    const key = `${Math.floor(red / 16)}:${Math.floor(green / 16)}:${Math.floor(blue / 16)}`;
    const bucket = buckets.get(key) ?? { count: 0, red: 0, green: 0, blue: 0 };
    bucket.count += 1;
    bucket.red += red;
    bucket.green += green;
    bucket.blue += blue;
    buckets.set(key, bucket);
  }

  const minimumUsefulSize =
    samples.length >= 1000
      ? Math.max(2, Math.floor(samples.length * 0.0005))
      : 1;
  let candidates = Array.from(buckets.values())
    .filter((bucket) => bucket.count >= minimumUsefulSize)
    .map((bucket) => ({
      color: [
        bucket.red / bucket.count,
        bucket.green / bucket.count,
        bucket.blue / bucket.count,
      ] as Rgb,
      count: bucket.count,
    }))
    .sort((first, second) => second.count - first.count);

  if (candidates.length < count) {
    candidates = Array.from(buckets.values())
      .map((bucket) => ({
        color: [
          bucket.red / bucket.count,
          bucket.green / bucket.count,
          bucket.blue / bucket.count,
        ] as Rgb,
        count: bucket.count,
      }))
      .sort((first, second) => second.count - first.count);
  }

  const centers: Rgb[] = locked.length ? [...locked] : [candidates[0].color];

  while (centers.length < count) {
    let best = candidates[0];
    let bestScore = -1;

    for (const candidate of candidates) {
      const nearestDistance = Math.min(
        ...centers.map((center) => distance(candidate.color, center)),
      );
      const score = nearestDistance * (1 + Math.log2(candidate.count + 1));
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }

    if (bestScore <= 0) break;
    centers.push([...best.color] as Rgb);
  }

  return centers;
}

function dominantCellColor(
  pixels: Uint8ClampedArray,
  sampleWidth: number,
  startX: number,
  startY: number,
  cellWidth: number,
  cellHeight: number,
) {
  const buckets = new Map<
    string,
    { count: number; red: number; green: number; blue: number }
  >();

  for (let y = 0; y < cellHeight; y += 1) {
    for (let x = 0; x < cellWidth; x += 1) {
      const offset = ((startY + y) * sampleWidth + startX + x) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const key = `${red >> 5}:${green >> 5}:${blue >> 5}`;
      const bucket = buckets.get(key) ?? {
        count: 0,
        red: 0,
        green: 0,
        blue: 0,
      };
      bucket.count += 1;
      bucket.red += red;
      bucket.green += green;
      bucket.blue += blue;
      buckets.set(key, bucket);
    }
  }

  let dominant = buckets.values().next().value as {
    count: number;
    red: number;
    green: number;
    blue: number;
  };
  for (const bucket of buckets.values()) {
    if (bucket.count > dominant.count) dominant = bucket;
  }

  return [
    dominant.red / dominant.count,
    dominant.green / dominant.count,
    dominant.blue / dominant.count,
  ] as Rgb;
}

function reduceColors(
  samples: Rgb[],
  requestedCount: number,
  locked: Rgb[] = [],
  distance: ColourDistance = distanceSquared,
) {
  let centers = chooseStartingCenters(
    samples,
    requestedCount,
    locked,
    distance,
  );
  let assignments = new Array(samples.length).fill(0);

  for (let iteration = 0; iteration < 12; iteration += 1) {
    const totals = centers.map(() => [0, 0, 0, 0]);

    assignments = samples.map((sample) => {
      let nearest = 0;
      let nearestDistance = Number.POSITIVE_INFINITY;
      centers.forEach((center, index) => {
        const difference = distance(sample, center);
        if (difference < nearestDistance) {
          nearest = index;
          nearestDistance = difference;
        }
      });
      totals[nearest][0] += sample[0];
      totals[nearest][1] += sample[1];
      totals[nearest][2] += sample[2];
      totals[nearest][3] += 1;
      return nearest;
    });

    centers = centers.map((center, index) => {
      const total = totals[index];
      return index >= locked.length && total[3]
        ? ([
            total[0] / total[3],
            total[1] / total[3],
            total[2] / total[3],
          ] as Rgb)
        : center;
    });
  }

  const counts = centers.map(() => 0);
  assignments.forEach((assignment) => {
    counts[assignment] += 1;
  });
  const clusters = centers
    .map((center, index) => ({ center, count: counts[index], oldIndex: index }))
    .filter((cluster) => cluster.count > 0 || cluster.oldIndex < locked.length)
    .sort((first, second) => second.count - first.count);

  const oldToNew = new Map(
    clusters.map((cluster, index) => [cluster.oldIndex, index]),
  );
  const sortedAssignments = assignments.map(
    (assignment) => oldToNew.get(assignment) ?? 0,
  );

  if (clusters.length === 1) {
    const [red, green, blue] = clusters[0].center;
    const luminance = red * 0.299 + green * 0.587 + blue * 0.114;
    clusters.push({
      center: luminance > 128 ? [0, 0, 0] : [255, 255, 255],
      count: 0,
      oldIndex: -1,
    });
  }

  return {
    colors: clusters.map((cluster) => cluster.center),
    assignments: sortedAssignments,
  };
}

function reductionError(
  samples: Rgb[],
  reduction: ReturnType<typeof reduceColors>,
) {
  return samples.reduce((total, sample, index) => {
    const color = reduction.colors[reduction.assignments[index]];
    return total + distanceSquared(sample, color);
  }, 0);
}

function reduceColorsForChoice(samples: Rgb[], choice: ColorCountChoice) {
  if (typeof choice === "number") return reduceColors(samples, choice);

  let selected = reduceColors(samples, choice.min);
  let previousError = reductionError(samples, selected);

  for (let count = choice.min + 1; count <= choice.max; count += 1) {
    const candidate = reduceColors(samples, count);
    const candidateError = reductionError(samples, candidate);
    const improvement =
      previousError > 0 ? (previousError - candidateError) / previousError : 0;

    if (improvement < 0.1) break;
    selected = candidate;
    previousError = candidateError;
  }

  return selected;
}

function drawFittedImage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
  fit: FitMode,
  position: CropPosition,
  zoom: number,
) {
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  const sourceAspect = image.naturalWidth / image.naturalHeight;
  const targetAspect = width / height;

  if (fit === "cover") {
    let baseWidth = image.naturalWidth;
    let baseHeight = image.naturalHeight;
    if (sourceAspect > targetAspect) {
      baseWidth = image.naturalHeight * targetAspect;
    } else {
      baseHeight = image.naturalWidth / targetAspect;
    }
    const sourceWidth = baseWidth / zoom;
    const sourceHeight = baseHeight / zoom;
    const sourceX = (image.naturalWidth - sourceWidth) * (position.x / 100);
    const sourceY = (image.naturalHeight - sourceHeight) * (position.y / 100);
    context.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      width,
      height,
    );
    return;
  }

  const scale = Math.min(
    width / image.naturalWidth,
    height / image.naturalHeight,
  );
  const drawnWidth = image.naturalWidth * scale;
  const drawnHeight = image.naturalHeight * scale;
  context.drawImage(
    image,
    (width - drawnWidth) / 2,
    (height - drawnHeight) / 2,
    drawnWidth,
    drawnHeight,
  );
}

function CropPreview({
  image,
  aspect,
  fit,
  position,
  zoom,
  onPositionChange,
  onPick,
}: {
  image: HTMLImageElement;
  aspect: number;
  fit: FitMode;
  position: CropPosition;
  zoom: number;
  onPositionChange: (position: CropPosition) => void;
  onPick?: (hex: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{
    clientX: number;
    clientY: number;
    position: CropPosition;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const maximum = 800;
    canvas.width = Math.max(
      1,
      Math.round(aspect >= 1 ? maximum : maximum * aspect),
    );
    canvas.height = Math.max(
      1,
      Math.round(aspect >= 1 ? maximum / aspect : maximum),
    );
    const context = canvas.getContext("2d");
    if (!context) return;
    drawFittedImage(
      context,
      image,
      canvas.width,
      canvas.height,
      fit,
      position,
      zoom,
    );
  }, [aspect, fit, image, position, zoom]);

  function handlePointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (onPick) {
      const canvas = event.currentTarget;
      const bounds = canvas.getBoundingClientRect();
      const scale = Math.min(
        bounds.width / canvas.width,
        bounds.height / canvas.height,
      );
      const x = Math.floor(
        (event.clientX -
          bounds.left -
          (bounds.width - canvas.width * scale) / 2) /
          scale,
      );
      const y = Math.floor(
        (event.clientY -
          bounds.top -
          (bounds.height - canvas.height * scale) / 2) /
          scale,
      );
      if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return;
      const pixel = canvas.getContext("2d")?.getImageData(x, y, 1, 1).data;
      if (pixel) onPick(rgbToHex([pixel[0], pixel[1], pixel[2]]));
      return;
    }
    if (fit !== "cover") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      clientX: event.clientX,
      clientY: event.clientY,
      position,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || fit !== "cover") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    onPositionChange({
      x: Math.max(
        0,
        Math.min(
          100,
          drag.position.x -
            ((event.clientX - drag.clientX) / bounds.width) * 100,
        ),
      ),
      y: Math.max(
        0,
        Math.min(
          100,
          drag.position.y -
            ((event.clientY - drag.clientY) / bounds.height) * 100,
        ),
      ),
    });
  }

  return (
    <canvas
      ref={canvasRef}
      className={`crop-canvas${onPick ? " eyedropper" : fit === "cover" ? " draggable" : ""}`}
      role="img"
      aria-label="Image crop preview"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
    />
  );
}

export function convertImage(
  image: HTMLImageElement,
  document: ChartDocument,
  colorCount: ColorCountChoice,
  fit: FitMode,
  position: CropPosition,
  zoom: number,
  paletteMode: PaletteMode = "image",
  refinement?: { lockedHexes: readonly string[] },
) {
  const cellHeight = 8;
  const stitchWidth = cellHeight * cellAspectRatio(document);
  const cellWidth = Math.max(1, Math.round(stitchWidth));
  const sampleWidth = refinement
    ? Math.max(document.width, Math.round(document.width * stitchWidth))
    : document.width * cellWidth;
  const sampleHeight = document.height * cellHeight;
  const canvas = window.document.createElement("canvas");
  canvas.width = sampleWidth;
  canvas.height = sampleHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Your browser could not process this image.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  drawFittedImage(
    context,
    image,
    sampleWidth,
    sampleHeight,
    fit,
    position,
    zoom,
  );

  const pixels = context.getImageData(0, 0, sampleWidth, sampleHeight).data;
  const samples: Rgb[] = [];

  for (let row = 0; row < document.height; row += 1) {
    for (let column = 0; column < document.width; column += 1) {
      const startX = Math.round((column * sampleWidth) / document.width);
      const endX = Math.round(((column + 1) * sampleWidth) / document.width);
      samples.push(
        dominantCellColor(
          pixels,
          sampleWidth,
          startX,
          row * cellHeight,
          endX - startX,
          cellHeight,
        ),
      );
    }
  }

  if (paletteMode === "existing") {
    const existingColors = document.palette.map((color) => hexToRgb(color.hex));
    const cells = Array.from({ length: document.height }, (_, row) =>
      Array.from({ length: document.width }, (_, column) => {
        const sample = samples[row * document.width + column];
        let nearest = 0;
        existingColors.forEach((color, index) => {
          if (
            distanceSquared(sample, color) <
            distanceSquared(sample, existingColors[nearest])
          )
            nearest = index;
        });
        return document.palette[nearest].id;
      }),
    );
    return { palette: document.palette.map((color) => ({ ...color })), cells };
  }

  const reduced =
    refinement && typeof colorCount === "number"
      ? reduceColors(
          samples,
          colorCount,
          refinement.lockedHexes.map(hexToRgb),
          perceivedDistance,
        )
      : reduceColorsForChoice(samples, colorCount);
  const importKey = Date.now();
  const palette = reduced.colors.map((color, index) => ({
    id: `import-${importKey}-${index}`,
    hex: rgbToHex(color),
  }));
  const cells = Array.from({ length: document.height }, (_, row) =>
    Array.from({ length: document.width }, (_, column) => {
      const assignment = reduced.assignments[row * document.width + column];
      return palette[assignment].id;
    }),
  );

  return { palette, cells };
}

function ImportChartPreview({ document }: { document: ChartDocument }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width, height } = document;
  const grid = useMemo(() => {
    const minor: string[] = [];
    const major: string[] = [];
    for (let column = 1; column < width; column++) {
      (column % 5 === 0 ? major : minor).push(`M${column} 0V${height}`);
    }
    for (let row = 1; row < height; row++) {
      (row % 5 === 0 ? major : minor).push(`M0 ${row}H${width}`);
    }
    return { minor: minor.join(" "), major: major.join(" ") };
  }, [height, width]);
  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    const colors = new Map(document.palette.map(({ id, hex }) => [id, hex]));
    document.cells.forEach((row, y) => {
      row.forEach((id, x) => {
        context.fillStyle = colors.get(id) ?? "#ffffff";
        context.fillRect(x, y, 1, 1);
      });
    });
  }, [document]);
  return (
    <div className="image-import-chart">
      <canvas
        ref={canvasRef}
        className="image-import-chart-canvas"
        width={width}
        height={height}
        role="img"
        aria-label="Converted chart at your gauge"
      />
      <svg
        className="image-import-chart-grid"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d={grid.minor} vectorEffect="non-scaling-stroke" />
        <path d={grid.major} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

export function ImageImporter({ document, onImport }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const imageUrlRef = useRef<string | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fit, setFit] = useState<FitMode>("cover");
  const [sizeMode, setSizeMode] = useState<SizeMode>("current");
  const [targetWidth, setTargetWidth] = useState(document.width);
  const [cropPosition, setCropPosition] = useState<CropPosition>({
    x: 50,
    y: 50,
  });
  const [cropZoom, setCropZoom] = useState(1);
  const [colorCount, setColorCount] = useState(
    Math.min(5, Math.max(2, document.palette.length)),
  );
  const [paletteMode, setPaletteMode] = useState<PaletteMode>("image");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [lockedHexes, setLockedHexes] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [lockHex, setLockHex] = useState("");
  const [cleanSpeckles, setCleanSpeckles] = useState(false);
  const [previewView, setPreviewView] = useState<"chart" | "knitted">("chart");
  const [conversion, setConversion] = useState<{
    request: object;
    result: ImportResult | null;
  } | null>(null);
  const [paletteEdits, setPaletteEdits] = useState<{
    source: ImportResult;
    edits: Record<string, PaletteEdit>;
  } | null>(null);

  function releaseImage() {
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    imageUrlRef.current = null;
    setImage(null);
    setPreviewUrl(null);
    setError("");
  }

  useEffect(
    () => () => {
      if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!previewUrl) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = triggerRef.current;
    dialog.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        releaseImage();
      }
      if (event.key !== "Tab") return;
      const controls = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), select:not(:disabled)",
        ),
      );
      const first = controls[0];
      const last = controls.at(-1);
      if (!first || !last) return;
      const active = dialog.ownerDocument.activeElement;
      if (
        active === dialog ||
        !dialog.contains(active) ||
        (event.shiftKey ? active === first : active === last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener("keydown", closeOnEscape, true);
    return () => {
      window.removeEventListener("keydown", closeOnEscape, true);
      trigger?.focus();
    };
  }, [previewUrl]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      setError("Choose a PNG, JPEG, or WebP image smaller than 10 MB.");
      return;
    }

    releaseImage();
    setTargetWidth(document.width);
    setSizeMode("current");
    setFit("cover");
    setCropPosition({ x: 50, y: 50 });
    setCropZoom(1);
    setPaletteMode("image");
    setLockedHexes([]);
    setPicking(false);
    setLockHex("");
    setCleanSpeckles(false);
    setPreviewView("chart");
    setPaletteEdits(null);
    setLoading(true);
    const url = URL.createObjectURL(file);
    imageUrlRef.current = url;
    const nextImage = new Image();
    nextImage.onload = () => {
      setImage(nextImage);
      setPreviewUrl(url);
      setLoading(false);
    };
    nextImage.onerror = () => {
      setLoading(false);
      setError("That image could not be opened.");
      URL.revokeObjectURL(url);
      imageUrlRef.current = null;
    };
    nextImage.src = url;
  }

  function createChart() {
    if (!refined) return;
    try {
      onImport(
        refined.palette.map((color) => ({ ...color })),
        refined.cells.map((row) => [...row]),
      );
      releaseImage();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "The chart could not be imported.",
      );
    }
  }

  function lockColour(hex: string) {
    if (!/^#[0-9a-f]{6}$/i.test(hex) || lockedHexes.length >= colorCount)
      return;
    const normalized = hex.toLowerCase();
    if (!lockedHexes.includes(normalized))
      setLockedHexes([...lockedHexes, normalized]);
    setLockHex("");
    setPicking(false);
  }

  function editPalette(id: string, edit: PaletteEdit) {
    if (!base) return;
    setPaletteEdits((current) => {
      const edits = current?.source === base ? current.edits : {};
      return {
        source: base,
        edits: { ...edits, [id]: { ...edits[id], ...edit } },
      };
    });
  }

  const imageAspect = image ? image.naturalWidth / image.naturalHeight : 1;
  const finalWidth =
    sizeMode === "image"
      ? Math.max(1, Math.min(MAX_CHART_STITCHES, Math.round(targetWidth)))
      : document.width;
  const matchedHeight = Math.round(
    (finalWidth * cellAspectRatio(document)) / imageAspect,
  );
  const finalHeight =
    sizeMode === "image"
      ? Math.max(1, Math.min(MAX_CHART_ROWS, matchedHeight))
      : document.height;
  const physicalAspect = (finalWidth * cellAspectRatio(document)) / finalHeight;
  const previewFrame = {
    aspectRatio: physicalAspect,
    maxWidth: `${48 * physicalAspect}vh`,
  };
  const request = useMemo(
    () => ({
      image,
      document: { ...document, width: finalWidth, height: finalHeight },
      colorCount,
      fit,
      cropPosition,
      cropZoom,
      paletteMode,
      lockedHexes,
    }),
    [
      image,
      document,
      finalWidth,
      finalHeight,
      colorCount,
      fit,
      cropPosition,
      cropZoom,
      paletteMode,
      lockedHexes,
    ],
  );
  useEffect(() => {
    const { image } = request;
    if (!image) return;
    const timer = window.setTimeout(() => {
      try {
        const result = convertImage(
          image,
          request.document,
          request.colorCount,
          request.fit,
          request.cropPosition,
          request.cropZoom,
          request.paletteMode,
          { lockedHexes: request.lockedHexes },
        );
        setConversion({ request, result });
      } catch {
        setConversion({ request, result: null });
      }
    }, 100);
    return () => window.clearTimeout(timer);
  }, [request]);

  const preview = useMemo(() => {
    const source = conversion?.request === request ? conversion.result : null;
    if (!source) return null;
    const edits = paletteEdits?.source === source ? paletteEdits.edits : null;
    const lockedIds = new Set(
      request.paletteMode === "image"
        ? source.palette
            .filter((color) => request.lockedHexes.includes(color.hex))
            .map(({ id }) => id)
        : [],
    );
    const refined = refineImageImport(
      source,
      edits ?? {},
      lockedIds,
      cleanSpeckles,
    );
    const knitDocument = {
      ...request.document,
      palette: refined.palette,
      cells: refined.cells,
      stitchActions: undefined,
      stitchCellColors: undefined,
      stitchPalette: [],
      stitchColors: {},
    };
    return { source, edits, lockedIds, refined, knitDocument };
  }, [conversion, request, paletteEdits, cleanSpeckles]);
  const {
    source: base,
    edits,
    lockedIds,
    refined,
    knitDocument,
  } = preview ?? {};

  return (
    <>
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={chooseFile}
      />
      <button
        ref={triggerRef}
        className="secondary-button"
        onClick={() => inputRef.current?.click()}
        disabled={loading}
      >
        {loading ? "Opening…" : "From image"}
      </button>
      {error && !previewUrl ? (
        <span className="import-trigger-error" role="alert">
          {error}
        </span>
      ) : null}

      {previewUrl && image ? (
        <div className="modal-backdrop" role="presentation">
          <section
            ref={dialogRef}
            className="import-dialog image-import-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-title"
            tabIndex={-1}
          >
            <div className="import-dialog-heading">
              <div>
                <p className="eyebrow">Create from image</p>
                <h1 id="import-title">Import image</h1>
              </div>
              <button
                className="close-dialog"
                aria-label="Close image importer"
                onClick={releaseImage}
              >
                ×
              </button>
            </div>

            <div className="image-import-previews">
              <div className="image-import-preview-pane">
                <h2>Source image</h2>
                <div className="import-preview" style={previewFrame}>
                  <CropPreview
                    image={image}
                    aspect={physicalAspect}
                    fit={fit}
                    position={cropPosition}
                    zoom={cropZoom}
                    onPositionChange={setCropPosition}
                    onPick={
                      picking && paletteMode === "image"
                        ? lockColour
                        : undefined
                    }
                  />
                </div>
                {fit === "cover" ? (
                  <label className="image-zoom">
                    Image zoom
                    <input
                      type="range"
                      min="1"
                      max="2.5"
                      step="0.05"
                      value={cropZoom}
                      onChange={(event) =>
                        setCropZoom(Number(event.target.value))
                      }
                    />
                  </label>
                ) : null}
                <p className="import-note">
                  {picking && paletteMode === "image"
                    ? "Click a colour in the image to keep it."
                    : fit === "cover"
                      ? "Drag the image to adjust the crop."
                      : "Showing the whole image."}
                </p>
                {paletteMode === "image" ? (
                  <button
                    className="image-import-quiet-action image-import-eyedropper"
                    type="button"
                    aria-pressed={picking}
                    disabled={lockedHexes.length >= colorCount}
                    onClick={() => setPicking(!picking)}
                  >
                    {picking ? "Cancel picking" : "Pick a colour from image"}
                  </button>
                ) : null}
              </div>
              <div className="image-import-preview-pane">
                <div className="image-import-preview-heading">
                  <h2>Preview</h2>
                  <label className="knit-wake-toggle image-import-view-toggle">
                    <span
                      aria-hidden="true"
                      data-active={previewView === "chart"}
                    >
                      Chart
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label="Knitted preview"
                      checked={previewView === "knitted"}
                      onChange={(event) =>
                        setPreviewView(
                          event.target.checked ? "knitted" : "chart",
                        )
                      }
                    />
                    <span className="knit-toggle-track" aria-hidden="true" />
                    <span
                      aria-hidden="true"
                      data-active={previewView === "knitted"}
                    >
                      Knitted
                    </span>
                  </label>
                </div>
                <div
                  className="import-preview image-import-result"
                  style={previewFrame}
                >
                  {knitDocument ? (
                    previewView === "knitted" ? (
                      <ConnectedKnitPreview
                        document={knitDocument}
                        showDiagnostics={false}
                      />
                    ) : (
                      <ImportChartPreview document={knitDocument} />
                    )
                  ) : (
                    <p role="status">
                      {conversion?.request === request
                        ? "Could not render this image."
                        : "Updating preview…"}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="import-options">
              <label>
                Fit image
                <select
                  value={fit}
                  onChange={(event) => {
                    const nextFit = event.target.value as FitMode;
                    setFit(nextFit);
                    if (nextFit === "contain") setCropZoom(1);
                  }}
                >
                  <option value="cover">Fill chart</option>
                  <option value="contain">Show whole image</option>
                </select>
              </label>
              <label>
                Colours
                <select
                  value={paletteMode}
                  onChange={(event) =>
                    setPaletteMode(event.target.value as PaletteMode)
                  }
                >
                  <option value="image">Create from image</option>
                  <option value="existing">Use chart palette</option>
                </select>
              </label>
              {paletteMode === "image" ? (
                <label>
                  Number of colours
                  <select
                    value={colorCount}
                    onChange={(event) =>
                      setColorCount(Number(event.target.value))
                    }
                  >
                    {IMAGE_COLOUR_COUNTS.map((count) => (
                      <option
                        key={count}
                        value={count}
                        disabled={count < lockedHexes.length}
                      >
                        {count}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label>
                Chart size
                <select
                  value={sizeMode}
                  onChange={(event) =>
                    setSizeMode(event.target.value as SizeMode)
                  }
                >
                  <option value="current">
                    Keep {document.width} × {document.height}
                  </option>
                  <option value="image">Match image proportions</option>
                </select>
              </label>
              {sizeMode === "image" ? (
                <label>
                  Stitches wide
                  <input
                    type="number"
                    min="1"
                    max={MAX_CHART_STITCHES}
                    value={targetWidth}
                    onChange={(event) =>
                      setTargetWidth(Number(event.target.value) || 1)
                    }
                  />
                </label>
              ) : null}
            </div>

            <label className="image-import-cleanup">
              <input
                type="checkbox"
                checked={cleanSpeckles}
                onChange={(event) => setCleanSpeckles(event.target.checked)}
              />
              Clean up isolated stitches
              {cleanSpeckles && refined ? (
                <span>· {refined.removedSpeckles} changed</span>
              ) : null}
            </label>

            {paletteMode === "image" ? (
              <section
                className="image-import-palette"
                aria-label="Import palette"
              >
                <div className="image-import-palette-heading">
                  <h2>Palette</h2>
                  {edits ? (
                    <button
                      className="image-import-quiet-action"
                      type="button"
                      aria-label="Reset replacements and merges"
                      onClick={() => setPaletteEdits(null)}
                    >
                      Reset edits
                    </button>
                  ) : null}
                </div>
                <div className="image-import-palette-tools">
                  {lockedHexes.length < colorCount ? (
                    <label>
                      Lock a hex colour
                      <input
                        placeholder="#2244AA"
                        value={lockHex}
                        maxLength={7}
                        onChange={(event) => setLockHex(event.target.value)}
                      />
                    </label>
                  ) : null}
                  {/^(?:#)?[0-9a-f]{6}$/i.test(lockHex.trim()) ? (
                    <button
                      className="image-import-quiet-action"
                      type="button"
                      onClick={() =>
                        lockColour(`#${lockHex.trim().replace(/^#/, "")}`)
                      }
                    >
                      Lock colour
                    </button>
                  ) : null}
                </div>
                <p className="import-note">
                  Locked colours stay in the palette and are protected from
                  cleanup. Finish cropping and picking colours before replacing
                  or merging swatches.
                </p>
                {lockedHexes.length >= colorCount ? (
                  <p className="import-note">
                    Increase the number of colours or unlock one to pick
                    another.
                  </p>
                ) : null}
                {refined ? (
                  <ul className="image-import-swatches">
                    {refined.palette.map((color, index) => {
                      const locked = lockedIds?.has(color.id);
                      return (
                        <li key={color.id}>
                          {locked ? (
                            <span
                              className="image-import-locked-swatch"
                              style={{ backgroundColor: color.hex }}
                            />
                          ) : (
                            <input
                              type="color"
                              aria-label={`Replace colour ${index + 1}`}
                              value={color.hex}
                              onChange={(event) =>
                                editPalette(color.id, {
                                  hex: event.target.value,
                                })
                              }
                            />
                          )}
                          <span>
                            <strong>{color.hex.toUpperCase()}</strong>
                            <small>
                              {refined.counts[color.id] ?? 0} stitches
                            </small>
                          </span>
                          {locked ? (
                            <button
                              type="button"
                              className="image-import-row-action"
                              aria-label={`Unlock ${color.hex.toUpperCase()}`}
                              onClick={() =>
                                setLockedHexes(
                                  lockedHexes.filter(
                                    (hex) => hex !== color.hex,
                                  ),
                                )
                              }
                            >
                              Unlock
                            </button>
                          ) : refined.palette.length > 2 ? (
                            <select
                              className="image-import-row-action"
                              aria-label={`Merge colour ${index + 1} into`}
                              value=""
                              onChange={(event) =>
                                editPalette(color.id, {
                                  mergeInto: event.target.value,
                                })
                              }
                            >
                              <option value="" disabled>
                                Merge…
                              </option>
                              {refined.palette
                                .filter(({ id }) => id !== color.id)
                                .map((target) => (
                                  <option key={target.id} value={target.id}>
                                    {target.hex.toUpperCase()}
                                  </option>
                                ))}
                            </select>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </section>
            ) : null}

            <p className="import-note">
              Creates a {finalWidth} × {finalHeight} stitch chart.
              {document.garment
                ? " It opens in a new tab. Copy the motif into your hat or sock chart without changing its shaping."
                : " You can edit every stitch afterwards."}
            </p>
            {error ? (
              <p className="import-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="import-actions">
              <button
                className="image-import-quiet-action"
                onClick={releaseImage}
              >
                Cancel
              </button>
              <button
                className="primary-button"
                onClick={createChart}
                disabled={!refined}
              >
                Create chart
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
