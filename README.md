# LOCKSTEP

A daily logic puzzle that lives inside a Reddit post. One swipe moves **every**
piece at once — use walls to pull them out of sync and park each one on its own
pad, in as few moves as possible. A new puzzle every day (UTC), with a provably
optimal par, streaks, and a subreddit leaderboard.

Entry for **Reddit's Game of the Day Hackathon** (Devpost, 11 Nov – 8 Dec 2026,
$35,000 in prizes). Built with Devvit Web (React 19 + Tailwind 4 + Hono + Redis).

> Status (4 Dec 2026, Day 1): shared engine + deterministic puzzle bank done
> (212 puzzles, Dec 2026 – Jun 2027, all verified solvable at par). Game client
> and server routes in progress.

## How to play

- **Board:** 7×7. Pieces: A (pink circle), B (blue triangle), C (yellow square),
  each with a matching pad.
- **Move:** swipe (or arrow keys / WASD / D-pad) up, right, down, left. Every
  piece tries to move one cell that way. A piece stays put if its target is
  off-board, a block, or the cell another piece just moved into — so walls and
  edges pull pieces out of sync.
- **Win:** every piece on its own pad. Score = moves + 2 per hint.
  ★★★ at par, ★★ within par + 4, ★ for solving.
- **Undo** (Z) doesn't refund moves. **Reset** (X) restarts the puzzle.
  **Hint** (H, max 3) shows the first step of a shortest route, +2 score each.
- **Daily:** everyone gets the same puzzle per UTC date. Your first completion
  counts for the leaderboard and your streak (a new puzzle drops at 07:00 WIB).
  Finished? Post your spoiler-free result grid as a comment.

## Architecture

- `src/shared/engine/` — the game itself: rules, reverse-BFS solver (exact par),
  deterministic seeded generator, move-log replay (the server replays every log,
  so clients can't fake a solve).
- `src/server/` — Hono API on Devvit (`/api/init`, `/api/progress`,
  `/api/solve`, `/api/giveup`, `/api/comment`, `/api/flair`) + scheduler that
  posts the daily puzzle and a recap comment. State in Devvit Redis
  (see `src/server/core/keys.ts`).
- `src/client/` — splash (inline in the feed) + game (expanded view).
- `scripts/gen-bank.ts` — regenerates `src/server/data/puzzles.bank.json`
  (`npm run gen`). Puzzles are precomputed so no generation happens at request
  time; the bank lives in the server bundle only — future solutions never leak
  to the client.

## Local dev

```sh
npm install
npm run dev        # devvit playtest (needs a Reddit account: npx devvit login)
npm run test:unit  # engine tests
npm run test:types # tsc --build
npm run gen        # regenerate the puzzle bank
```

## Links

- Hackathon: https://redditgameofday2026.devpost.com/
- Devpost submission: (link after submit)
- Demo post: (link after upload)
