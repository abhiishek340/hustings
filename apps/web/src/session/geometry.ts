/** The room is drawn on a 1000 x 600 plane. Seats sit on an ellipse; the front is left open for you. */
export const ROOM = { w: 1000, h: 600, cx: 500, cy: 372 };
const SEAT = { rx: 416, ry: 204 };
export const TABLE = { rx: 372, ry: 158 };

export interface Spot {
  x: number;
  y: number;
  scale: number;
}

const STEPS = 720;
const arc: number[] = [0];
{
  let [px, py] = [0, -SEAT.ry];
  for (let i = 1; i <= STEPS; i++) {
    const t = (i / STEPS) * Math.PI;
    const [x, y] = [SEAT.rx * Math.sin(t), -SEAT.ry * Math.cos(t)];
    arc.push((arc[i - 1] as number) + Math.hypot(x - px, y - py));
    [px, py] = [x, y];
  }
}
const HALF = arc.at(-1) as number;

/** Position `share` of the way from the head of the table round to the front, on one side. */
function onEllipse(share: number, side: -1 | 1): Spot {
  const want = share * HALF;
  const i = arc.findIndex((a) => a >= want);
  const t = (Math.max(0, i) / STEPS) * Math.PI;
  const y = ROOM.cy - SEAT.ry * Math.cos(t);
  return {
    x: ROOM.cx + side * SEAT.rx * Math.sin(t),
    y,
    scale: 0.9 + ((y - (ROOM.cy - SEAT.ry)) / (2 * SEAT.ry)) * 0.32,
  };
}
const SHARES: Record<number, number[]> = {
  1: [0.4],
  2: [0.27, 0.57],
  3: [0.215, 0.425, 0.65],
  4: [0.165, 0.33, 0.505, 0.72],
  5: [0.14, 0.275, 0.415, 0.57, 0.76],
};
export const CHAIR_SPOT: Spot = onEllipse(0, 1);

/** Alternates left and right so the order at the table follows the order of seating. */
export function seatSpots(n: number): Spot[] {
  const left = SHARES[Math.ceil(n / 2)] ?? [];
  const right = SHARES[Math.floor(n / 2)] ?? [];
  return Array.from({ length: n }, (_, i) => {
    const k = i >> 1;
    return i % 2 === 0 ? onEllipse(left[k] ?? 0.7, -1) : onEllipse(right[k] ?? 0.7, 1);
  });
}

/** Bottom edge of each option paper. Papers grow upwards, so votes can always queue just below. */
export function paperSpots(n: number): { x: number; y: number }[] {
  const perRow = n <= 3 ? n : Math.ceil(n / 2);
  const rows = Math.ceil(n / perRow);
  const gapX = perRow >= 3 ? 192 : 236;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / perRow);
    const inRow = row === rows - 1 ? n - perRow * (rows - 1) : perRow;
    return {
      x: ROOM.cx + ((i % perRow) - (inRow - 1) / 2) * gapX,
      y: rows === 1 ? 386 : 342 + row * 130,
    };
  });
}
export const pctX = (x: number): string => `${(x / ROOM.w) * 100}%`;
export const pctY = (y: number): string => `${(y / ROOM.h) * 100}%`;
