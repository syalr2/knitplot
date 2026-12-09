"use client";

import { CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { ConnectedKnitPreview } from "./connected-knit-preview";
import { YokePhotoSample } from "./yoke-photo-sample";
import { YokeTourScene, type YokeTourSceneName } from "./yoke-tour-scene";
import {
  GarmentTourScene,
  type GarmentTourSceneName,
} from "./garment-tour-scene";
import type { GarmentKind } from "@/lib/garment-studio";
import { renderGarmentPhoto } from "@/lib/garment-photo";
import { loadGarmentTexture } from "./garment-knit-preview";
import {
  tutorialExamples,
  type TutorialExample,
} from "@/lib/tutorial-examples";

const TUTORIAL_STORAGE_KEY = "knitplot-tutorial-v1";

type TourStep = {
  target?: string;
  scene?: "file" | "studio-entry" | YokeTourSceneName | GarmentTourSceneName;
  eyebrow: string;
  title: string;
  body: string;
};

const regularSteps: TourStep[] = [
  {
    target: "colours",
    eyebrow: "Choose your yarn colours",
    title: "Start with the palette",
    body: "Click a colour to draw with it, change any swatch, or add up to 20 colours. The first colour is always the chart background.",
  },
  {
    target: "stitches",
    eyebrow: "Add chart instructions",
    title: "Keep stitches separate",
    body: "Add purl, cast-on, bind-off, shaping, and no-stitch cells here. Each instruction has its own editable display colour and works like a drawing swatch.",
  },
  {
    target: "chart-size",
    eyebrow: "Shape the chart",
    title: "Set stitches, rows, and gauge",
    body: "Chart size controls the number of stitches. Gauge controls each stitch’s proportions and calculates the finished measurements.",
  },
  {
    target: "drawing-tools",
    eyebrow: "Make changes",
    title: "Draw one stitch or a whole area",
    body: "Draw and drag, fill connected areas, erase, or select a rectangle. Undo, transformations, and zoom are here too.",
  },
  {
    target: "chart-canvas",
    eyebrow: "Your working chart",
    title: "Every rectangle is one stitch",
    body: "The row and column numbers stay attached to the grid as you zoom. Everything you import or generate remains editable here.",
  },
  {
    target: "workflow-actions",
    eyebrow: "More ways to work",
    title: "Import, follow, and print",
    body: "Start from an image, create printable instructions, or open Knit Mode while you work the pattern.",
  },
  {
    target: "knitted-preview",
    eyebrow: "See it knitted up",
    title: "Preview the fabric and repeats",
    body: "See your stitches and colours knit up as you edit. Try normal or mirrored repeats to see how the design comes together.",
  },
  {
    target: "chart-tabs",
    eyebrow: "Keep ideas together",
    title: "Work on several charts at once",
    body: "Open, duplicate, and compare up to eight charts in the same workspace. Each tab remembers its own preview and Knit Mode progress.",
  },
  {
    target: "file-menu",
    eyebrow: "Keep your work",
    title: "Save or move your chart",
    body: "Download an editable .knitplot file at any time. Signed-in users can also save to My Charts and continue on another computer.",
  },
];

const yokeSteps: TourStep[] = [
  {
    target: "new-circular-yoke",
    scene: "file",
    eyebrow: "Yoke Design Studio",
    title: "Open the Yoke Design Studio",
    body: "Choose File → Circular yoke to start a new design. This walkthrough uses a sample and won’t change your charts.",
  },
  {
    target: "yoke-measurements",
    scene: "measurements",
    eyebrow: "Yoke Design Studio",
    title: "Start with your measurements",
    body: "Enter body measurements plus ease, or finished sweater measurements directly. Use the diagrams if you’re unsure, then enter your gauge and choose Calculate targets.",
  },
  {
    target: "yoke-increase-schedule",
    scene: "schedule",
    eyebrow: "Yoke Design Studio",
    title: "Move or spread out increases",
    body: "Check the neckline and sleeve split counts first. In Increase schedule, change Round to move a set of increases, or edit the stitch positions to move individual increases within the repeat.",
  },
  {
    target: "yoke-short-rows",
    scene: "preview",
    eyebrow: "Yoke Design Studio",
    title: "Preview the shape and short rows",
    body: "Choose Preview yoke to check the shape and adjust any back-neck short-row turns before creating the chart. You can return to these settings with Edit shaping.",
  },
  {
    target: "yoke-views",
    scene: "editor",
    eyebrow: "Yoke Design Studio",
    title: "Choose a drawing view",
    body: "Use Standard chart for a straight grid, One repeat for detail, or Half yoke and Whole yoke to see how your design sits around the sweater.",
  },
  {
    target: "yoke-editing-scope",
    scene: "editor",
    eyebrow: "Yoke Design Studio",
    title: "Choose which repeats to edit",
    body: "Viewing repeat controls which repeat you see up close. Edit controls where new strokes go: this repeat, selected repeats (such as the front), or all repeats. To spread an existing motif, use Copy repeat instead.",
  },
  {
    target: "stitches",
    scene: "editor",
    eyebrow: "Yoke Design Studio",
    title: "Refine your shaping as you draw",
    body: "Use Stitches to draft shaping changes directly on the chart, then choose Review shaping changes to check the stitch counts before applying. Open Star Sweater from Help and examples to try it on a finished design.",
  },
];

const fullTour = [...regularSteps, ...yokeSteps];
type TourRoute = "full" | TutorialExample["tutorial"];

const exampleLabels: Record<
  TutorialExample["tutorial"],
  { type: string; tutorial: string }
> = {
  chart: { type: "Flat chart", tutorial: "Chart tutorial" },
  yoke: { type: "Circular yoke", tutorial: "Yoke tutorial" },
  sock: { type: "Sock Studio", tutorial: "Sock tutorial" },
  hat: { type: "Hat Studio", tutorial: "Hat tutorial" },
};

const garmentSteps = (kind: GarmentKind): TourStep[] => {
  const hat = kind === "hat";
  const name = hat ? "Hat Studio" : "Sock Studio";
  const steps: Omit<TourStep, "eyebrow">[] = [
    {
      target: "new-chart",
      scene: "studio-entry",
      title: `Open ${name}`,
      body: `Choose + New chart → ${name} to start. This tour uses a sample and won’t add or change any of your charts.`,
    },
    {
      target: "garment-plan-input",
      scene: "garment-plan",
      title: "Start with measurements or stitch counts",
      body: "Use measurements to plan from a size, or enter counts if you already know them. Enter your stitch and round gauge, then choose how many times the design repeats around.",
    },
    ...(hat
      ? [
          {
            target: "hat-crown-style",
            scene: "garment-plan" as const,
            title: "Choose how the crown decreases",
            body: "Choose spiral, paired, or centred double decreases. Start with the suggested schedule, or open Custom decrease placement to set the rounds and shift the start of the crown.",
          },
          {
            target: "hat-brim",
            scene: "garment-plan" as const,
            title: "Plan the brim",
            body: "Choose no brim, a solid brim, or a separate colourwork brim. For a solid brim, pick 1×1 rib, 2×2 rib, or stockinette.",
          },
        ]
      : [
          {
            target: "sock-heel-style",
            scene: "garment-plan" as const,
            title: "Plan the heel, foot and toe",
            body: "Choose a short-row or afterthought heel. Finished foot length includes the toe; KnitPlot reserves toe rounds so they don’t count toward the colourwork chart. Use the suggested toe rounds or enter your own.",
          },
        ]),
    {
      target: "garment-chart",
      scene: "garment-editor",
      title: hat ? "Draw from brim to crown" : "Design the leg and foot",
      body: hat
        ? "Use Repeat for a close-up or Whole hat to see the full round. Body edits repeat around the hat. For crown colourwork, choose whether edits apply to this repeat or all repeats."
        : "In the sock plan, choose a plain foot, reuse the leg chart, or draw a separate foot chart. When the foot has its own chart, switch between Leg, Foot, and Both as you work.",
    },
    ...(hat
      ? [
          {
            target: "hat-move-decrease",
            scene: "garment-editor" as const,
            title: "Move a crown decrease round",
            body: "Choose Move decrease, click a decrease in the chart, then pick its new round. The written crown instructions follow the new schedule.",
          },
        ]
      : []),
    {
      target: "garment-colours",
      scene: "garment-editor",
      title: hat
        ? "Choose a brim colour"
        : "Choose colours for the cuff, heel and toe",
      body: hat
        ? "For a solid brim, pick a yarn from the palette or enter a custom colour. Use Edit hat plan to revisit the gauge, size, and shaping."
        : "Pick these yarns independently from the palette, or enter a custom colour. Use Edit sock plan to revisit the gauge and construction.",
    },
    {
      target: "garment-preview",
      scene: "garment-editor",
      title: hat ? "See the hat from all sides" : "See how your sock knits up",
      body: hat
        ? "The preview updates as you draw. Drag to rotate or tilt the hat, or toggle Fold brim up to compare. When you’re ready to knit, use Instructions for the written crown rounds or Knit mode to track your place."
        : "The knitted preview updates as you draw, so you can see how the motifs sit around the sock. When you’re ready to knit, use Instructions for the shaping steps or Knit mode to follow the chart.",
    },
  ];
  return steps.map((step) => ({ ...step, eyebrow: name }));
};

const tours: Record<TourRoute, TourStep[]> = {
  full: fullTour,
  chart: regularSteps,
  yoke: yokeSteps,
  sock: garmentSteps("sock"),
  hat: garmentSteps("hat"),
};

type Props = {
  tabsFull: boolean;
  onOpenExample: (id: TutorialExample["id"]) => void;
  onTourFileOpen: (open: boolean) => void;
  onShowShortcuts: () => void;
};

type TargetRect = {
  top: number;
  left: number;
  width: number;
  height: number;
  cardHeight: number;
};

function GarmentExamplePreview({ example }: { example: TutorialExample }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let active = true;
    void loadGarmentTexture()
      .then((texture) => {
        if (!active) return;
        renderGarmentPhoto(context, texture, example.document, 0, true);
        canvas.dataset.previewState = "ready";
      })
      .catch(() => {
        if (!active) return;
        canvas.dataset.previewState = "error";
        setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [example]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className={`tutorial-garment-art tutorial-garment-art--${example.document.garment?.kind}`}
        width={360}
        height={360}
        aria-label={`Knitted preview of ${example.title}`}
        role="img"
      />
      {failed && <p role="status">Preview unavailable</p>}
    </>
  );
}

function ExamplePreview({ example }: { example: TutorialExample }) {
  const label = `Knitted preview of ${example.title}`;
  return (
    <div className="tutorial-example-art">
      {example.document.yoke ? (
        <YokePhotoSample
          document={example.document}
          ariaLabel={label}
          thumbnail
        />
      ) : example.document.garment ? (
        <GarmentExamplePreview example={example} />
      ) : (
        <ConnectedKnitPreview
          document={example.document}
          repeatX={example.previewRepeats.x}
          repeatY={example.previewRepeats.y}
          showDiagnostics={false}
          ariaLabel={label}
          thumbnail
        />
      )}
    </div>
  );
}

export function OnboardingTour({
  tabsFull,
  onOpenExample,
  onTourFileOpen,
  onShowShortcuts,
}: Props) {
  const [view, setView] = useState<"closed" | "welcome" | "tour">("closed");
  const [stepIndex, setStepIndex] = useState(0);
  const [route, setRoute] = useState<TourRoute>("full");
  const garmentKind = route === "sock" || route === "hat" ? route : null;
  const steps = tours[route];
  const step = steps[stepIndex];
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const tourCardRef = useRef<HTMLElement>(null);
  const helpButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let timer: number | null = null;
    try {
      if (!window.localStorage.getItem(TUTORIAL_STORAGE_KEY)) {
        timer = window.setTimeout(() => {
          if (!window.document.querySelector('[role="dialog"]'))
            setView("welcome");
        }, 550);
      }
    } catch {
      // The tour still works from the help button when browser storage is unavailable.
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, []);

  function rememberTour() {
    try {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, "seen");
    } catch {
      // Private browsing should not prevent closing the tutorial.
    }
  }

  const closeTutorial = useCallback(() => {
    try {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, "seen");
    } catch {
      /* Closing remains available when storage is full. */
    }
    setView("closed");
    setTargetRect(null);
    onTourFileOpen(false);
    helpButtonRef.current?.focus({ preventScroll: true });
  }, [onTourFileOpen]);

  function goToStep(index: number, nextSteps = steps) {
    setTargetRect(null);
    setStepIndex(index);
    onTourFileOpen(nextSteps[index].scene === "file");
  }

  function startTour(nextRoute: TourRoute = "full") {
    rememberTour();
    setRoute(nextRoute);
    goToStep(0, tours[nextRoute]);
    setView("tour");
  }

  function openExample(id: TutorialExample["id"]) {
    if (tabsFull) return;
    rememberTour();
    onOpenExample(id);
    setView("closed");
  }

  useEffect(() => {
    if (view !== "tour") return;
    const { target, scene } = step;
    const root =
      scene === "garment-plan" || scene === "garment-editor"
        ? window.document.querySelector("[data-garment-tour-scene]")
        : scene && scene !== "file" && scene !== "studio-entry"
          ? window.document.querySelector("[data-yoke-tour-scene]")
          : window.document;
    const element = target
      ? root?.querySelector<HTMLElement>(`[data-tour="${target}"]`)
      : null;
    if (!element) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear measurements when the external DOM target no longer exists.
      setTargetRect(null);
      return;
    }
    const details = element instanceof HTMLDetailsElement ? element : null;
    const detailsWasOpen = details?.open ?? false;
    if (details && !detailsWasOpen) details.open = true;
    element.scrollIntoView({
      behavior: "smooth",
      block: "center",
      inline: "nearest",
    });
    const update = () => {
      const rect = element.getBoundingClientRect();
      setTargetRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        cardHeight: tourCardRef.current?.offsetHeight ?? 0,
      });
    };
    const observer = new ResizeObserver(update);
    if (tourCardRef.current) observer.observe(tourCardRef.current);
    const timer = window.setTimeout(update, 280);
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      if (details && !detailsWasOpen) details.open = false;
    };
  }, [view, step]);

  useEffect(() => {
    if (view === "closed") return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeTutorial();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [view, closeTutorial]);

  useEffect(() => {
    const card = tourCardRef.current;
    if (
      view === "tour" &&
      card &&
      !card.contains(window.document.activeElement)
    )
      card.focus({ preventScroll: true });
  }, [view, stepIndex]);

  const bubbleStyle = (() => {
    if (!targetRect || typeof window === "undefined") return {};
    if (window.innerWidth < 640)
      return { left: 12, right: 12, bottom: 12 } satisfies CSSProperties;
    const width = Math.min(350, window.innerWidth - 32);
    const left = Math.max(
      16,
      Math.min(
        window.innerWidth - width - 16,
        targetRect.left + targetRect.width / 2 - width / 2,
      ),
    );
    const below = targetRect.top + targetRect.height + 16;
    const above = targetRect.top - targetRect.cardHeight - 16;
    const maxTop = window.innerHeight - targetRect.cardHeight - 12;
    const top = Math.max(12, Math.min(maxTop, below <= maxTop ? below : above));
    return { left, top, width } satisfies CSSProperties;
  })();

  return (
    <>
      <button
        ref={helpButtonRef}
        className="help-button"
        aria-label="Help and examples"
        title="Help and examples"
        onClick={() => setView("welcome")}
      >
        ?
      </button>

      {view === "welcome" ? (
        <div className="tutorial-backdrop" role="presentation">
          <section
            className="tutorial-welcome"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tutorial-welcome-title"
          >
            <button
              className="close-dialog tutorial-close"
              aria-label="Close tutorial"
              onClick={closeTutorial}
            >
              ×
            </button>
            <div className="tutorial-welcome-copy">
              <span className="tutorial-yarn-mark" aria-hidden="true" />
              <p className="eyebrow">Welcome to KnitPlot</p>
              <h1 id="tutorial-welcome-title">Plot something wonderful.</h1>
              <p>
                Create, preview, save, and follow your own colourwork charts.
                Take a two-minute tour or explore one of these editable
                examples.
              </p>
              <div className="tutorial-welcome-actions">
                <button className="primary-button" onClick={() => startTour()}>
                  Show me around
                </button>
                <button onClick={closeTutorial}>I’ll explore myself</button>
              </div>
            </div>
            <div className="tutorial-examples">
              {tutorialExamples.map((example) => (
                <article className="tutorial-example-card" key={example.id}>
                  <ExamplePreview example={example} />
                  <div className="tutorial-example-caption">
                    <span>{exampleLabels[example.tutorial].type}</span>
                    <h2>{example.title}</h2>
                    <div className="tutorial-card-actions">
                      <button
                        className="secondary-button tutorial-open-example"
                        onClick={() => openExample(example.id)}
                        disabled={tabsFull}
                      >
                        Open example
                      </button>
                      <button
                        className="tutorial-card-link"
                        onClick={() => startTour(example.tutorial)}
                      >
                        {exampleLabels[example.tutorial].tutorial}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <footer className="tutorial-welcome-footer">
              {tabsFull ? (
                <p className="tutorial-limit-note">
                  Close a chart tab before opening an example.
                </p>
              ) : null}
              <button
                className="tutorial-card-link"
                onClick={() => {
                  closeTutorial();
                  onShowShortcuts();
                }}
              >
                Keyboard shortcuts
              </button>
            </footer>
          </section>
        </div>
      ) : null}

      {view === "tour" ? (
        <>
          {step.scene === "garment-plan" || step.scene === "garment-editor" ? (
            garmentKind && (
              <GarmentTourScene kind={garmentKind} scene={step.scene} />
            )
          ) : step.scene &&
            step.scene !== "file" &&
            step.scene !== "studio-entry" ? (
            <YokeTourScene scene={step.scene} />
          ) : null}
          <div
            className={
              step.scene ? "tour-layer tour-layer-guided" : "tour-layer"
            }
            aria-live="polite"
          >
            {targetRect ? (
              <div
                className="tour-highlight"
                style={{
                  top: targetRect.top - 7,
                  left: targetRect.left - 7,
                  width: targetRect.width + 14,
                  height: targetRect.height + 14,
                }}
              />
            ) : (
              <div className="tour-dim" />
            )}
            <section
              ref={tourCardRef}
              className={
                targetRect ? "tour-card" : "tour-card tour-card-centered"
              }
              style={bubbleStyle}
              role="dialog"
              aria-modal={step.scene ? true : undefined}
              aria-label={`Tutorial step ${stepIndex + 1} of ${steps.length}`}
              tabIndex={-1}
              onKeyDown={(event) => {
                if (!step.scene) return;
                event.stopPropagation();
                if (event.key === "Escape") {
                  closeTutorial();
                  return;
                }
                if (event.key !== "Tab") return;
                const buttons = Array.from(
                  event.currentTarget.querySelectorAll("button"),
                );
                const index = buttons.findIndex(
                  (button) => button === window.document.activeElement,
                );
                if (
                  index === -1 ||
                  (event.shiftKey ? index === 0 : index === buttons.length - 1)
                ) {
                  event.preventDefault();
                  buttons[event.shiftKey ? buttons.length - 1 : 0]?.focus();
                }
              }}
            >
              <div className="tour-card-progress">
                <span>
                  {stepIndex + 1} of {steps.length}
                </span>
                <button aria-label="Skip tutorial" onClick={closeTutorial}>
                  ×
                </button>
              </div>
              <p className="eyebrow">{step.eyebrow}</p>
              <h2>{step.title}</h2>
              <p>{step.body}</p>
              <div className="tour-card-actions">
                <button onClick={closeTutorial}>Skip tour</button>
                <div>
                  {stepIndex > 0 ? (
                    <button onClick={() => goToStep(stepIndex - 1)}>
                      Back
                    </button>
                  ) : null}
                  <button
                    className="primary-button"
                    onClick={() => {
                      if (stepIndex === steps.length - 1) closeTutorial();
                      else goToStep(stepIndex + 1);
                    }}
                  >
                    {stepIndex === steps.length - 1 ? "Start creating" : "Next"}
                  </button>
                </div>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </>
  );
}
