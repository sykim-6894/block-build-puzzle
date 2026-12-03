export type Shape = [number, number][]; // [col, row]

export interface Piece {
  shape: Shape;
  color: number; // 0..4
  bombAt?: number; // index into shape that carries a bomb
}

function s(rows: string[]): Shape {
  const out: Shape = [];
  rows.forEach((line, r) => [...line].forEach((ch, c) => ch === '#' && out.push([c, r])));
  return out;
}

// weight: how often it shows up. small = 1-2 cells (bosses can ban them).
export const SHAPES: { shape: Shape; w: number; small?: boolean }[] = [
  { shape: s(['#']), w: 3, small: true },
  { shape: s(['##']), w: 4, small: true },
  { shape: s(['#', '#']), w: 4, small: true },
  { shape: s(['###']), w: 5 },
  { shape: s(['#', '#', '#']), w: 5 },
  { shape: s(['####']), w: 4 },
  { shape: s(['#', '#', '#', '#']), w: 4 },
  { shape: s(['#####']), w: 2 },
  { shape: s(['#', '#', '#', '#', '#']), w: 2 },
  { shape: s(['##', '##']), w: 6 },
  { shape: s(['###', '###', '###']), w: 2 },
  { shape: s(['###', '###']), w: 2 },
  { shape: s(['##', '##', '##']), w: 2 },
  { shape: s(['#.', '##']), w: 3 },
  { shape: s(['.#', '##']), w: 3 },
  { shape: s(['##', '#.']), w: 3 },
  { shape: s(['##', '.#']), w: 3 },
  { shape: s(['#.', '#.', '##']), w: 2 },
  { shape: s(['.#', '.#', '##']), w: 2 },
  { shape: s(['##', '#.', '#.']), w: 2 },
  { shape: s(['##', '.#', '.#']), w: 2 },
  { shape: s(['###', '#..']), w: 2 },
  { shape: s(['###', '..#']), w: 2 },
  { shape: s(['#..', '###']), w: 2 },
  { shape: s(['..#', '###']), w: 2 },
  { shape: s(['###', '.#.']), w: 2 },
  { shape: s(['.#.', '###']), w: 2 },
  { shape: s(['#.', '##', '#.']), w: 2 },
  { shape: s(['.#', '##', '.#']), w: 2 },
  { shape: s(['##.', '.##']), w: 2 },
  { shape: s(['.##', '##.']), w: 2 },
  { shape: s(['#.', '##', '.#']), w: 2 },
  { shape: s(['.#', '##', '#.']), w: 2 },
  { shape: s(['#..', '#..', '###']), w: 1 },
  { shape: s(['..#', '..#', '###']), w: 1 },
  { shape: s(['###', '#..', '#..']), w: 1 },
  { shape: s(['###', '..#', '..#']), w: 1 },
];

export function shapeSize(shape: Shape): { w: number; h: number } {
  let w = 0;
  let h = 0;
  for (const [c, r] of shape) {
    w = Math.max(w, c + 1);
    h = Math.max(h, r + 1);
  }
  return { w, h };
}
