/** A move as stored: plain numbers (`from`, `to`, `promotion`, `captured`). */
export type SavedMove = Readonly<Record<string, number | undefined>>;

const same = (a: SavedMove, b: SavedMove) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].every(
    (key) => a[key] === b[key]
  );

/**
 * Plays saved moves from the start of a game. Stops before the first one that
 * is not legal (damaged data), so the result is always a valid game.
 */
export function replayMoves<S, M extends object>(
  rules: { moves: (s: S) => M[]; newGame: () => S; play: (s: S, m: M) => S },
  saved: readonly SavedMove[]
): { history: S[]; trail: M[] } {
  let state = rules.newGame();
  const history = [state];
  const trail: M[] = [];
  for (const wanted of saved) {
    const move = rules.moves(state).find((m) => same(m as SavedMove, wanted));
    if (!move) {
      break;
    }
    state = rules.play(state, move);
    history.push(state);
    trail.push(move);
  }
  return { history, trail };
}
