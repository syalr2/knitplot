export const sockSectionSizes = [25, 30, 40, 50, 75, 100] as const;
export const defaultSockSectionRows = 50;
export function sockSectionSize(saved?: number) {
  return (
    sockSectionSizes.find((size) => size === saved) ?? defaultSockSectionRows
  );
}

/** Keep saved markers in global round order; no window ever crosses the heel. */
export function sockKnitSections(
  height: number,
  footRows: number,
  maximum: number,
) {
  const legRows = height - footRows;
  const parts = [
    { part: "Leg" as const, offset: 0, length: legRows },
    { part: "Foot" as const, offset: legRows, length: footRows },
  ];
  return parts.flatMap(({ part, offset, length }) =>
    Array.from({ length: Math.ceil(length / maximum) }, (_, index) => {
      const start = index * maximum + 1;
      const end = Math.min(length, start + maximum - 1);
      return {
        part,
        offset,
        length,
        start,
        end,
        firstRound: offset + start,
        lastRound: offset + end,
      };
    }),
  );
}
