// Opponent for two-player board games: negamax with alpha-beta pruning,
// iterative deepening and a node budget. The budget (not a clock) keeps it
// deterministic and short on slow phones. No React imports.

export type BotLevel = "easy" | "medium" | "hard";

export interface SearchGame<S, M> {
  /** Value of the position for the side to move. */
  evaluate: (state: S) => number;
  /** Moves worth looking at beyond the depth limit (captures). */
  forcing: (state: S) => M[];
  /** All legal moves, best guesses first (faster pruning). */
  moves: (state: S) => M[];
  /** Value for the side to move when it has no legal move. */
  noMoves: (state: S, ply: number) => number;
  play: (state: S, move: M) => S;
  /** 0 or 1: whose move it is (one side may move twice, e.g. draughts). */
  side: (state: S) => 0 | 1;
}

export interface SearchLimits {
  depth: number;
  nodes: number;
  /** Random amount added to each root move, so weak levels make mistakes. */
  noise: number;
}

const QUIET_PLIES = 6;

export function bestMove<S, M>(
  game: SearchGame<S, M>,
  state: S,
  limits: SearchLimits,
  random: () => number = Math.random
): M | null {
  let nodes = 0;
  const outOfNodes = () => nodes > limits.nodes;

  /** Value of `next` seen from the side that moved out of `from`. */
  const scoreOf = (
    from: S,
    next: S,
    alpha: number,
    beta: number,
    search: (s: S, a: number, b: number) => number
  ) =>
    game.side(next) === game.side(from)
      ? search(next, alpha, beta)
      : -search(next, -beta, -alpha);

  const quiet = (s: S, alpha: number, beta: number, left: number): number => {
    nodes += 1;
    let best = game.evaluate(s);
    if (best >= beta || left === 0 || outOfNodes()) {
      return best;
    }
    let low = Math.max(alpha, best);
    for (const move of game.forcing(s)) {
      const value = scoreOf(s, game.play(s, move), low, beta, (n, a, b) =>
        quiet(n, a, b, left - 1)
      );
      best = Math.max(best, value);
      low = Math.max(low, value);
      if (low >= beta) {
        break;
      }
    }
    return best;
  };

  const negamax = (
    s: S,
    depth: number,
    alpha: number,
    beta: number,
    ply: number
  ): number => {
    if (depth <= 0) {
      return quiet(s, alpha, beta, QUIET_PLIES);
    }
    nodes += 1;
    const moves = game.moves(s);
    if (moves.length === 0) {
      return game.noMoves(s, ply);
    }
    let best = Number.NEGATIVE_INFINITY;
    let low = alpha;
    for (const move of moves) {
      const value = scoreOf(s, game.play(s, move), low, beta, (n, a, b) =>
        negamax(n, depth - 1, a, b, ply + 1)
      );
      best = Math.max(best, value);
      low = Math.max(low, value);
      if (low >= beta || outOfNodes()) {
        break;
      }
    }
    return best;
  };

  let ranked = game.moves(state).map((move) => ({
    bonus: random() * limits.noise,
    move,
    value: 0,
  }));
  if (ranked.length === 0) {
    return null;
  }
  for (let depth = 1; depth <= limits.depth; depth += 1) {
    let low = Number.NEGATIVE_INFINITY;
    const round: typeof ranked = [];
    for (const entry of ranked) {
      // The window is widened by the noise, so every kept value is exact.
      const value =
        entry.bonus +
        scoreOf(
          state,
          game.play(state, entry.move),
          low - limits.noise,
          Number.POSITIVE_INFINITY,
          (n, a, b) => negamax(n, depth - 1, a, b, 1)
        );
      if (outOfNodes() && depth > 1) {
        break;
      }
      round.push({ ...entry, value });
      low = Math.max(low, value);
    }
    if (round.length < ranked.length) {
      break; // unfinished depth: keep the last complete one
    }
    // Stable sort: equal moves keep the order of the previous depth.
    ranked = round.sort((a, b) => b.value - a.value);
  }
  return ranked[0].move;
}
