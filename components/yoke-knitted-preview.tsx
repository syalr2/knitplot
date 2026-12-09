"use client";
import { useState, type RefObject } from "react";
import type { ChartDocument } from "@/lib/chart";
import type { YokePreviewView, YokeSweaterView } from "@/lib/yoke-preview-view";
import { yokeRepeatSides } from "@/lib/yoke-repeat-labels";
import { sameYokePreviewGeometry } from "@/lib/preview-freshness";
import { ConnectedKnitPreview } from "./connected-knit-preview";
import { YokePhotoSample } from "./yoke-photo-sample";
import { SharePreview } from "./share-preview";
import { PreviewZoom, type PreviewTextureChoice } from "./preview-zoom";
import {
  fitsSweaterPhoto,
  SWEATER_PREVIEW_TOO_DEEP,
} from "@/lib/yoke-photo-preview";

export function YokeKnittedPreview({
  document,
  liveDocument,
  canvasRef,
  stale,
  onRefresh,
  shareName,
  texture,
  initialView = "whole",
}: {
  document: ChartDocument;
  liveDocument?: ChartDocument;
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  stale?: boolean;
  onRefresh?: () => void;
  shareName?: string;
  texture?: PreviewTextureChoice;
  initialView?: "whole" | "front" | "back";
}) {
  const [open, setOpen] = useState(true);
  const [view, setView] = useState<
    Exclude<YokePreviewView, YokeSweaterView> | "sweater"
  >(initialView);
  const [repeat, setRepeat] = useState(0);
  const repeatCount = document.yoke?.measurements.repeats ?? 1;
  const selectedRepeat = Math.min(repeat, repeatCount - 1);
  const sweaterUnavailable = view === "sweater" && !fitsSweaterPhoto(document);
  const fabricDocument =
    view !== "sweater" &&
    stale &&
    liveDocument &&
    sameYokePreviewGeometry(document, liveDocument)
      ? liveDocument
      : document;
  return (
    <details
      className="preview panel"
      data-yoke-preview-view={view}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="panel-heading collapsible-heading">
        <div className="preview-heading-copy">
          <h1>Knitted up</h1>
        </div>
        <span className="collapse-label">
          Show / hide <span aria-hidden="true">⌄</span>
        </span>
      </summary>
      {open ? (
        <div className="preview-content">
          <div className="repeat-controls preview-toolbar">
            <div className="preview-repeat-options">
              <label>
                View
                <select
                  className="yoke-preview-view-select"
                  value={view}
                  onChange={(event) =>
                    setView(event.target.value as typeof view)
                  }
                >
                  <option value="whole">Whole yoke</option>
                  <option value="front">Front half</option>
                  <option value="back">Back half</option>
                  <option value="repeat">One repeat</option>
                  <option value="sweater">Sweater</option>
                </select>
              </label>
              {view === "repeat" ? (
                <label>
                  Preview repeat
                  <select
                    value={selectedRepeat}
                    onChange={(event) => setRepeat(Number(event.target.value))}
                  >
                    {yokeRepeatSides(repeatCount).map(({ name, repeats }) => (
                      <optgroup key={name} label={name}>
                        {repeats.map(({ number, section }) => (
                          <option key={section} value={section}>
                            {number} · {name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            <div className="preview-toolbar-actions">
              {onRefresh && (
                <button
                  className="primary-button refresh-preview-button"
                  onClick={onRefresh}
                >
                  Refresh preview
                </button>
              )}
              {canvasRef && shareName !== undefined && !sweaterUnavailable && (
                <SharePreview
                  canvasRef={canvasRef}
                  name={shareName}
                  view={view}
                  stale={stale}
                />
              )}
            </div>
          </div>
          {sweaterUnavailable ? (
            <p role="status">{SWEATER_PREVIEW_TOO_DEEP}</p>
          ) : (
            <PreviewZoom texture={texture}>
              {view === "sweater" ? (
                <YokePhotoSample
                  document={document}
                  canvasRef={canvasRef}
                  texture={texture?.value}
                />
              ) : (
                <ConnectedKnitPreview
                  document={fabricDocument}
                  canvasRef={canvasRef}
                  texture={texture?.value}
                  showDiagnostics={false}
                  yokeView={view}
                  yokeRepeat={view === "repeat" ? selectedRepeat : undefined}
                />
              )}
            </PreviewZoom>
          )}
        </div>
      ) : null}
    </details>
  );
}
