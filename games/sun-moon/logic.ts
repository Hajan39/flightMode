// Pure Sun & Moon (Takuzu/Binairo) helpers — extracted from the component so
// they can be unit-tested without React Native.

import type { SunMoonLevel } from "./levels";

/** A single cell: sun, moon, or blank. */
export type SunMoonCell = "S" | "M" | ".";

/** Parse level rows ("S"/"M"/".") into a flat cell array (row-major). */
export function parseRows(rows: string[]): SunMoonCell[] {
  const cells: SunMoonCell[] = [];
  for (const row of rows) {
    for (const ch of row) {
      cells.push(ch as SunMoonCell);
    }
  }
  return cells;
}

/** Serialize a flat cell array back into row strings. */
export function serializeRows(cells: SunMoonCell[], size: number): string[] {
  const rows: string[] = [];
  for (let r = 0; r < size; r += 1) {
    rows.push(cells.slice(r * size, (r + 1) * size).join(""));
  }
  return rows;
}

export const cellIndex = (row: number, col: number, size: number): number =>
  row * size + col;

/**
 * Flat indices of every cell currently involved in a rule violation:
 * - part of a run of 3+ identical symbols in a row or column, or
 * - a symbol that appears more than size/2 times in its row or column.
 * Blank cells are never conflicts.
 */
export function findConflicts(cells: SunMoonCell[], size: number): Set<number> {
  const conflicts = new Set<number>();
  const half = size / 2;

  const checkLine = (indices: number[]) => {
    // Runs of 3+ identical symbols.
    let runStart = 0;
    for (let i = 1; i <= indices.length; i += 1) {
      const prev = cells[indices[i - 1]];
      const same = i < indices.length && cells[indices[i]] === prev;
      if (!same) {
        const runLen = i - runStart;
        if (runLen >= 3 && prev !== ".") {
          for (let j = runStart; j < i; j += 1) {
            conflicts.add(indices[j]);
          }
        }
        runStart = i;
      }
    }
    // A symbol used more than half the line length.
    let suns = 0;
    let moons = 0;
    for (const idx of indices) {
      if (cells[idx] === "S") {
        suns += 1;
      } else if (cells[idx] === "M") {
        moons += 1;
      }
    }
    if (suns > half) {
      for (const idx of indices) {
        if (cells[idx] === "S") {
          conflicts.add(idx);
        }
      }
    }
    if (moons > half) {
      for (const idx of indices) {
        if (cells[idx] === "M") {
          conflicts.add(idx);
        }
      }
    }
  };

  for (let r = 0; r < size; r += 1) {
    checkLine(Array.from({ length: size }, (_, c) => cellIndex(r, c, size)));
  }
  for (let c = 0; c < size; c += 1) {
    checkLine(Array.from({ length: size }, (_, r) => cellIndex(r, c, size)));
  }

  return conflicts;
}

/** Every cell is filled (no blanks). */
export function isComplete(cells: SunMoonCell[]): boolean {
  return cells.every((cell) => cell !== ".");
}

/** Complete and free of conflicts — the win condition. */
export function isSolvedGrid(cells: SunMoonCell[], size: number): boolean {
  return isComplete(cells) && findConflicts(cells, size).size === 0;
}

/**
 * Cheap local validity check used by the solver: after placing a symbol at
 * `idx`, does its row/column stay free of triples and half-count overflows?
 */
function placementValid(
  cells: SunMoonCell[],
  size: number,
  idx: number
): boolean {
  const half = size / 2;
  const row = Math.floor(idx / size);
  const col = idx % size;
  const value = cells[idx];

  const at = (r: number, c: number): SunMoonCell =>
    r < 0 || r >= size || c < 0 || c >= size ? "." : cells[r * size + c];

  // Triples through (row, col) horizontally and vertically.
  for (let offset = -2; offset <= 0; offset += 1) {
    if (
      at(row, col + offset) === value &&
      at(row, col + offset + 1) === value &&
      at(row, col + offset + 2) === value
    ) {
      return false;
    }
    if (
      at(row + offset, col) === value &&
      at(row + offset + 1, col) === value &&
      at(row + offset + 2, col) === value
    ) {
      return false;
    }
  }

  // Half-count overflow in the row and column.
  let rowCount = 0;
  let colCount = 0;
  for (let i = 0; i < size; i += 1) {
    if (at(row, i) === value) {
      rowCount += 1;
    }
    if (at(i, col) === value) {
      colCount += 1;
    }
  }
  return rowCount <= half && colCount <= half;
}

/**
 * Hint: the first cell (row-major) whose current value differs from the
 * level's stored solution — blank or wrong symbol alike — together with the
 * correct symbol for it. Returns null when every cell already matches the
 * solution (i.e. the grid is complete and correct).
 */
export function getHintCell(
  cells: string[],
  level: SunMoonLevel
): { index: number; value: "S" | "M" } | null {
  const solutionCells = parseRows(level.solution);
  for (let i = 0; i < solutionCells.length; i += 1) {
    if (cells[i] !== solutionCells[i]) {
      return { index: i, value: solutionCells[i] as "S" | "M" };
    }
  }
  return null;
}

/**
 * Count completions of the given grid (rows of "S"/"M"/".") that satisfy both
 * rules, stopping early at `cap`. Backtracking over the first blank cell with
 * triple/half-count pruning. `countSolutions(givens, size) === 1` means the
 * puzzle has a unique solution.
 *
 * Precondition: the givens themselves must be rule-consistent. Placement
 * validation only inspects lines through newly placed cells, so a violation
 * made entirely of given cells (e.g. a pre-existing SSS run) is not detected
 * here — the level test suite enforces givens ⊂ a valid solution instead.
 */
export function countSolutions(
  givens: string[],
  size: number,
  cap = 2
): number {
  const cells = parseRows(givens);
  let found = 0;

  const solve = (start: number): void => {
    if (found >= cap) {
      return;
    }
    let idx = -1;
    for (let i = start; i < cells.length; i += 1) {
      if (cells[i] === ".") {
        idx = i;
        break;
      }
    }
    if (idx === -1) {
      found += 1;
      return;
    }
    for (const value of ["S", "M"] as const) {
      cells[idx] = value;
      if (placementValid(cells, size, idx)) {
        solve(idx + 1);
      }
      cells[idx] = ".";
      if (found >= cap) {
        return;
      }
    }
  };

  solve(0);
  return found;
}

/**
 * Whether the symbol a player left in `index` is a mistake: the cell is
 * filled and the grid has a conflict that was not there before the player
 * started on that cell (`baseline`).
 *
 * Judged when the player moves on, not on every tap: a cell cycles
 * blank → sun → moon, so placing a moon always passes through a sun, and
 * that passing sun must not count against the player.
 */
export function leftMistake(
  cells: readonly SunMoonCell[],
  size: number,
  index: number,
  baseline: ReadonlySet<number>
): boolean {
  if (cells[index] === ".") {
    return false;
  }
  for (const c of findConflicts(cells as SunMoonCell[], size)) {
    if (!baseline.has(c)) {
      return true;
    }
  }
  return false;
}
