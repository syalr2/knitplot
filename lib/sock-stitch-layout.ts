import { sockShaping, sockShortRowPairs, type Heel } from "./garment-studio";

const wrap = (value: number, length: number) =>
  ((value % length) + length) % length;

export function createSockStitchLayout(
  stitches: number,
  cuffRows: number,
  legRows: number,
  heel: Heel,
) {
  const { half, gussetStart, gussetDecreaseRounds } = sockShaping(stitches);
  const firstFoot = cuffRows + legRows;
  // Round 0 is the pickup round; decrease rounds are 1, 3, 5, …
  const gussetRounds = heel === "flap" ? gussetDecreaseRounds * 2 : 0;
  const shortRowPairs = sockShortRowPairs(stitches);
  const shortRowBounds = (pair: number) => {
    const inset = Math.max(0, shortRowPairs - Math.abs(shortRowPairs - pair));
    return { first: inset, end: half - inset };
  };
  const extraGussetStitches = (footRound: number) =>
    gussetRounds && footRound >= 0
      ? Math.max(0, gussetStart - stitches - 2 * Math.ceil(footRound / 2))
      : 0;

  return {
    firstFoot,
    gussetRounds,
    extraGussetStitches,
    shortRowPairs,
    shortRowBounds,
    address(round: number, lane: number) {
      // Lane zero is the edge of the held instep, not the beginning-of-round
      // marker. Moving that marker to the sole cannot shift the chart.
      const column = wrap(half + lane, stitches);
      const footRound = round - firstFoot;
      if (round < cuffRows) return { region: "cuff" as const, row: 0, column };
      if (footRound < 0)
        return {
          region: "leg" as const,
          row: round - cuffRows,
          column,
        };
      const region = footRound < gussetRounds && lane < 0 ? "gusset" : "foot";
      return { region, row: wrap(footRound, legRows), column };
    },
  };
}
