export type CableDirection = "l" | "r";
export type CableUnder = "k" | "p";
export type CrossCableAction =
  | `x${number}-${number}-${CableDirection}-${CableUnder}`
  | `x212-${CableDirection}`;

export function threeGroupCableAction(
  direction: CableDirection,
): CrossCableAction {
  return `x212-${direction}`;
}

export function twoGroupCableAction(
  over: number,
  under: number,
  direction: CableDirection,
  stitchUnder: CableUnder,
  maxWidth: number,
): CrossCableAction | null {
  return Number.isInteger(over) &&
    Number.isInteger(under) &&
    over > 0 &&
    under > 0 &&
    over + under <= maxWidth
    ? `x${over}-${under}-${direction}-${stitchUnder}`
    : null;
}

function readCrossCable(action: string) {
  if (action === "x212-l" || action === "x212-r")
    return {
      kind: "three" as const,
      direction: action === "x212-l" ? ("l" as const) : ("r" as const),
      width: 5,
    };
  const match = /^x([1-9]\d{0,2})-([1-9]\d{0,2})-([lr])-([kp])$/.exec(action);
  if (!match) return null;
  const over = Number(match[1]);
  const under = Number(match[2]);
  return {
    kind: "two" as const,
    over,
    under,
    width: over + under,
    direction: match[3] as CableDirection,
    stitchUnder: match[4] as CableUnder,
  };
}

export function isCrossCableAction(
  action: unknown,
  maxWidth: number,
): action is CrossCableAction {
  if (typeof action !== "string") return false;
  const cable = readCrossCable(action);
  return cable !== null && cable.width <= maxWidth;
}

export function crossCableWidth(action: CrossCableAction) {
  return readCrossCable(action)?.width ?? 1;
}

export function mirrorCrossCable(action: CrossCableAction): CrossCableAction {
  const cable = readCrossCable(action);
  if (!cable) return action;
  const direction = cable.direction === "l" ? "r" : "l";
  return cable.kind === "three"
    ? threeGroupCableAction(direction)
    : `x${cable.over}-${cable.under}-${direction}-${cable.stitchUnder}`;
}

export function crossCableOption(value: CrossCableAction) {
  const cable = readCrossCable(value);
  if (!cable) return undefined;
  const left = cable.direction === "l";
  const side = left ? "left" : "right";
  const hold = left ? "front" : "back";
  if (cable.kind === "three")
    return {
      value,
      shortLabel: `2/1/2 ${left ? "LPC" : "RPC"}`,
      label: `2 over 1 over 2 ${side} purl cross`,
      help: `Hold 2 stitches in ${hold} on a cable needle. Hold the next stitch in back on a second cable needle. Knit 2 from the left needle, purl 1 from the second cable needle, then knit 2 from the first.`,
    };
  const { over, under } = cable;
  const purl = cable.stitchUnder === "p";
  const underVerb = purl ? "purl" : "knit";
  const held = left ? over : under;
  const next = left ? `${underVerb} ${under}` : `knit ${over}`;
  const fromCable = left ? `knit ${over}` : `${underVerb} ${under}`;
  return {
    value,
    shortLabel: `${over}/${under} ${left ? "L" : "R"}${purl ? "P" : ""}C`,
    label: `${over} over ${under} ${side} ${purl ? "purl " : ""}cross`,
    help: `Hold ${held} ${held === 1 ? "stitch" : "stitches"} in ${hold}, ${next} from the left needle, then ${fromCable} from the cable needle.`,
  };
}
