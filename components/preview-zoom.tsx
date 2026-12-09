"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  knitTextures,
  knitTextureLabels,
  type KnitTexture,
} from "@/lib/yarn-material";

const levels = [100, 125, 150, 175, 200, 225, 250];

export type PreviewTextureChoice = {
  value: KnitTexture;
  onChange: (texture: KnitTexture) => void;
};

/** Magnify the existing preview without changing the rendering or export. */
export function PreviewZoom({
  children,
  texture,
}: {
  children: ReactNode;
  texture?: PreviewTextureChoice;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ x: number; y: number } | null>(null);
  const grab = useRef<{
    id: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const [level, setLevel] = useState(0);
  const [pan, setPan] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const percent = levels[level];
  const scale = percent / 100;
  const zoomed = scale > 1 && size.width > 0 && size.height > 0;
  const panning = zoomed && pan;

  useLayoutEffect(() => {
    const shell = frame.current;
    const art = content.current;
    if (!shell || !art) return;
    const measure = () => {
      const width = shell.clientWidth;
      const height = art.offsetHeight;
      setSize((old) =>
        old.width === width && old.height === height ? old : { width, height },
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(shell);
    observer.observe(art);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const box = viewport.current;
    const point = anchor.current;
    if (!box || !point) return;
    anchor.current = null;
    box.scrollTo(
      point.x * scale - box.clientWidth / 2,
      point.y * scale - box.clientHeight / 2,
    );
  }, [scale]);

  function changeZoom(next: number) {
    const box = viewport.current;
    if (next === level || next < 0 || next >= levels.length) return;
    if (box)
      anchor.current = {
        x: (box.scrollLeft + box.clientWidth / 2) / scale,
        y:
          (box.scrollTop +
            Math.min(box.clientHeight, window.innerHeight * 0.7) / 2) /
          scale,
      };
    if (next === 0) setPan(false);
    setLevel(next);
  }

  return (
    <div ref={frame} className="preview-zoom">
      <div className="preview-zoom-bar">
        {texture && (
          <label className="preview-texture">
            Yarn
            <select
              aria-label="Yarn texture"
              value={texture.value}
              onChange={(event) =>
                texture.onChange(event.currentTarget.value as KnitTexture)
              }
            >
              {knitTextures.map((material) => (
                <option key={material} value={material}>
                  {knitTextureLabels[material]}
                </option>
              ))}
            </select>
          </label>
        )}
        <div
          className="zoom-controls"
          role="group"
          aria-label="Knitted preview zoom"
        >
          <span>Preview zoom</span>
          <button
            type="button"
            aria-label="Zoom out knitted preview"
            onClick={() => changeZoom(level - 1)}
            disabled={level === 0}
          >
            −
          </button>
          <button
            type="button"
            className="preview-zoom-reset"
            aria-label={`Reset knitted preview zoom (${percent}%)`}
            title="Reset preview zoom"
            onClick={() => changeZoom(0)}
            disabled={level === 0}
          >
            {percent}%
          </button>
          <button
            type="button"
            aria-label="Zoom in knitted preview"
            onClick={() => changeZoom(level + 1)}
            disabled={level === levels.length - 1}
          >
            +
          </button>
        </div>
        {zoomed && (
          <button
            type="button"
            className="secondary-button preview-pan-button"
            aria-pressed={pan}
            onClick={() => setPan(!pan)}
            title="Drag to pan the zoomed preview"
          >
            Pan
          </button>
        )}
      </div>
      <div
        ref={viewport}
        className={`preview-zoom-viewport${zoomed ? " is-zoomed" : ""}${panning ? " is-panning" : ""}`}
        style={
          zoomed ? { maxHeight: `min(${size.height}px, 70vh)` } : undefined
        }
        tabIndex={zoomed ? 0 : undefined}
        aria-label={zoomed ? "Scrollable knitted preview" : undefined}
        role={zoomed ? "region" : undefined}
        onKeyDown={(event) => {
          if (zoomed && /^(Arrow|Page|Home$|End$)/.test(event.key))
            event.stopPropagation();
        }}
        onPointerDownCapture={(event) => {
          if (!panning || event.button !== 0 || grab.current) return;
          const box = event.currentTarget;
          grab.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            left: box.scrollLeft,
            top: box.scrollTop,
          };
          box.setPointerCapture(event.pointerId);
          event.stopPropagation();
        }}
        onPointerMove={(event) => {
          const start = grab.current;
          if (start?.id !== event.pointerId) return;
          event.currentTarget.scrollTo(
            start.left - event.clientX + start.x,
            start.top - event.clientY + start.y,
          );
        }}
        onLostPointerCapture={(event) => {
          if (grab.current?.id === event.pointerId) grab.current = null;
        }}
      >
        <div
          style={
            zoomed
              ? { width: size.width * scale, height: size.height * scale }
              : undefined
          }
        >
          <div
            ref={content}
            style={
              zoomed
                ? {
                    width: size.width,
                    transform: `scale(${scale})`,
                    transformOrigin: "top left",
                  }
                : undefined
            }
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
