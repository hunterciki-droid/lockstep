# LOCKSTEP — Day 1 NOTES (Fri 4 Dec 2026)

## R12 SDK verification (vs installed @devvit/web 0.15.4) — ALL PASS
- `context` from `@devvit/web/server`: `userId`, `postId`, `subredditName`,
  `subredditId`, `username`, `postData`, `loid`, `commentId` (BaseContext).
  Spec's `reddit.getCurrentUsername()` also exists, but `context.username` is direct.
- `reddit.submitPost`, `reddit.submitCustomPost` (incl. `runAs: 'USER'`),
  `reddit.submitComment`, `reddit.setUserFlair`, `reddit.getCurrentUsername` — all on RedditClient.
- `redis` from `@devvit/web/server`: get/set `{nx:true}`, hGetAll/hSet/hIncrBy,
  zAdd/zRange/zRank, del, exists.
- Client: `requestExpandedMode(event: MouseEvent, entry: string, options?)`,
  `navigateTo`, `navigateToPost` — in `@devvit/web/client`.
- Server bootstrap: Hono + `createServer`/`getServerPort` from `@devvit/web/server` (template index.ts).
- Template AGENTS.md notes: type aliases > interfaces, named exports, NEVER cast
  types, `navigateTo` not window.location, showToast not alert, no Blocks code.
  (AGENTS.md mentions tRPC + `npm run type-check`, but the template has plain Hono
  routes and only `test:types` — follow the actual code.)

## R1 (Wakekeepers) — CLEAR
Wakekeepers = plan-ahead signal-card game (choose 6 one-use cards, fleet executes).
Not live-swipe. Proceed with Lockstep.

## Spikes (need Reddit account — BLOCKED, see below)
- [ ] user-action comment (`reddit.submitComment` as user)
- [ ] `setUserFlair` from app account
- [ ] scheduler cron firing
- [ ] `requestExpandedMode` iOS/Android/desktop
- [ ] swipe in expanded view on iOS (no back-gesture conflict)

## BLOCKER
`devvit login` / upload / playtest / test subreddit need the user's Reddit
account. Account unknown to Muse. Options: (a) browser task with user's Reddit
login in the browser profile, (b) user runs `npx devvit login` + creates the
test subreddit, or (c) user supplies Reddit username so Muse can check.
Local build + engine + bank do NOT need Reddit login.

## Engine status — DONE 4 Dec ~10:40 WIB
- src/shared/engine/{constants,hash,rng,rules,solver,generator,log}.ts,
  src/shared/{date,share}.ts, src/shared/types/api.ts — written per SPEC.
- Solver uses Uint16 dist + 0xFFFF sentinel (spec's Uint8/255 would overflow
  on long paths; behavior identical for par-sized distances).
- `npm run test:unit` 6/6 PASS, `npm run test:types` (tsc --build) PASS,
  `npm run lint` clean, `npm run build` (vite) PASS, dist/ has no "solution"
  string in client bundles.
- Bank: `npm run gen` OK — 212 puzzles (2026-12-01..2027-06-30), all in range,
  no Monday fallback, ~32 s. Dec 8 (#8, Tue, Easy, par 10, sol RUURRRULDL).
- TS notes: engine imports use `.ts` extensions (required for node
  --experimental-strip-types); enabled via `rewriteRelativeImportExtensions`
  in tools/tsconfig.base.json (composite-safe). Test file needs node types:
  tools/tsconfig.shared.json types: ["node"].
- Local git: main, 2 commits (4076cca engine+bank, 3b435ee remove snoo.png).
  snoo.png removed: snapshot push is UTF-8 only, asset unused by new splash.
- GitHub: MCP create_repository 403 (integration lacks create rights, same as
  triage-copilot). Repo creation delegated to browser task (GitHub web UI,
  hunterciki-droid, public, empty). push_files to be tried after repo exists;
  if the App isn't installed on the new repo it will 403 too — then push via
  browser as fallback.
- Connected GitHub accounts: Ruagl (default) + hunterciki-droid
  (8d80f888fcc945b09f10fd389d28feb9) — always pass --account for hunterciki-droid.

## Repo push — BLOCKED 4 Dec ~11:00 WIB, lalu GAGAL 403 + repo ter-init (11:02 WIB)
- Repo CREATED via browser: https://github.com/hunterciki-droid/lockstep
  (public, empty, 0 commits — verified: list_commits "409 Git Repository is empty").
- `push_files` FAILED 403 "Resource not accessible by integration": the
  meta-muse-ai GitHub App is NOT installed on the new repo (new repos are not
  auto-included in the installation's repo selection).
- FIX (needs user, 1 click): open https://github.com/apps/meta-muse-ai/installations/new
  (as hunterciki-droid) → Repository access → select `lockstep` → Save.
  Then re-run push_files (manifest /tmp/lockstep-paths, 49 files, branch main).
- User tapped Save ~11:02 WIB ("Udah") → push_files retried 11:02:37 WIB →
  FAILED AGAIN 403 at "failed to create tree: POST .../git/trees".
  BUT GitHub created an "Initial commit" (sha 4d2bbbc01c8c74cba55c0fa7734eabe4bba6dd1b,
  11:02:33 WIB) containing ONLY an EMPTY README.md (blob e69de29).
  Repo is NO LONGER empty; the 49 files were NOT pushed.
- Likely cause: App access still propagating right after Save (or the MCP token
  was minted before Save). Retry 10+ min after Save has a good chance.
  Retry follows the existing-repo procedure: branch main exists, head = 4d2bbb...;
  the empty README will be overwritten by the project's real README (selected
  in the manifest — intended, nothing of value lost). Do NOT record the initial
  commit as a successful snapshot.
- No sync record was created (failed write never advances the record).
- Do NOT retry create_repository (same 403) or push_files until the App has access.

## Day 2 status — DONE 4 Dec ~14:00 WIB (server routes + playable GameApp)
- Server (Hono): `src/server/core/{keys,puzzle,user,play,stats,flair,post,recap}.ts`
  + `routes/api.ts` (GET /api/splash, GET /api/init, POST /api/progress,
  /api/solve, /api/giveup, /api/comment, /api/flair, /api/tutorial, /api/forge)
  + `routes/scheduler.ts` (POST /internal/scheduler/daily-post, idempotent,
  posts recap comment on yesterday's post as APP + distinguish, best-effort)
  + `routes/menu.ts` (post-today) + `routes/triggers.ts` (on-app-install).
  `routes/forms.ts` + template `src/shared/api.ts` + `useCounter.ts` deleted.
- Client (React): `lib/api.ts` (ApiRequestError, JSON boundary is the only
  `any`), `lib/replay.ts` (lightweight positions/moves/hints, no dist table),
  `hooks/{useInit,useGame,useSwipe,useKeyboard}`, `components/{Board,
  MiniBoard, ResultCard, TutorialOverlay, ParRoutePlayer}`, splash.tsx +
  game.tsx rewritten, index.css risograph theme (paper #F5F0E6, ink #16161D,
  pink #FF3D7F, blue #2556F5, sun #FFB800).
- devvit.json: permissions redis + reddit scope user; scheduler daily-post
  0 0 * * * + retries 5 0 * * * / 30 0 * * *; menu post-today only; forms removed.
- Verifikasi: test:unit 6/6 PASS, test:types PASS, lint clean, build PASS.
  Client bundles: splash default.js ~1.6 KB gz, game.js ~6.7 KB gz (budgets
  60 KB / 250 KB). 20 sample bank solutions grep'd in dist/client: 0 leaks.
- Fixes along the way: tools/tsconfig.server.json include now covers
  src/server/data/*.json (TS6307); isPostId guard for submitComment's
  `t3_${string}` type; SplashResponse gained blocks+tokens for the mini board.
- NOT done (Day 3): stats/leaderboard/streak polish in ResultCard is wired
  but the Day-3 items (streak display details, splash polish, scheduler
  verification, forge builder UI — server endpoint exists, no client form yet).
  Upload/playtest still blocked on Reddit login (see BLOCKER above).
- ⚠️ `.github/workflows/ci.yaml` was NOT touched this session (task rule).
  The `- parallel:` block in it is suspected invalid for GitHub Actions
  (steps must be a list of step objects) — verify/fix before relying on CI.

