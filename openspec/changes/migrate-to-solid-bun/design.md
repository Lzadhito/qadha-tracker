# Design

## Context

See proposal.md for motivation. What shapes the approach:

- The app is client-only: React Router 7 in SPA mode, static files on Netlify with a `/* -> /index.html` rewrite, and `vite-plugin-pwa` with a prompt-based update.
- Writes are local-first. `app/lib/outbox.ts` (queue in localStorage) and `app/lib/sync.ts` (drain to Supabase) contain no React. They touch the UI through `subscribe/getOps`, a shared TanStack `QueryClient`, and a lazy import of `sonner` for one error toast.
- 13 of the non-test files directly in `app/lib` import nothing from React. The 10 test files cover this logic, and no component is tested.
- `per-prayer-day-log` is complete but not archived, so `openspec/specs/qadha-logging` still describes the removed prayer-time selector.
- Two other plans touch the same screens: the "Langit pastel" design (three PRs, PR 1 in progress in React) and the habit tracker (plan only).

### What a throwaway spike showed (2026-12-26, outside the repo)

Bun 1.4.5 installed Solid 2.0.6, Solid Router 2.0.1, `@tanstack/solid-query` 6.0.0-rc.7, Kobalte 2.1.2, `@lucide/solid` 1.96.0, `solid-sonner` 1.0.0, Vite 8.4.6 with `@solidjs/vite-plugin` 3.0.1, Tailwind 4 and `vite-plugin-pwa` 2.0.0. Type checking and the production build passed. In Chromium these worked: an outbox-style store driving a count, a query falling back to cached data when its request failed, a toast, a dialog with tabs, a select, client navigation, and reloading a deep link offline.

Not proven: rendering a reactive component inside Vitest with happy-dom. A test that worked in the browser saw empty output there. Not tried: Kobalte's calendar, infinite queries, and a Netlify build with Bun.

## Goals / Non-Goals

**Goals:**
- Each screen is written once in Solid, in its final design.
- `master` stays releasable at every step, and the switch can be rolled back without data loss.
- The offline write path is carried over, not redesigned.

**Non-Goals:**
- Sharing components between React and Solid, or running both in production.
- Replacing the outbox with a sync library.
- Bun's bundler, test runner, server or Worker API.

## Decisions

**1. Order: design PR 1, Bun, Solid with the new design, habit tracker.**
Design PR 1 is mostly CSS variables, the font and Tailwind classes, which are framework-independent. Design PR 2 and PR 3 are component work, so they are folded into the Solid rewrite. The habit tracker starts after the switch and brings the bottom navigation. Alternatives: finishing the design in React first writes every screen twice; porting to Solid with the old look and then restyling does the same for markup. The cost is that look and framework change together, so visual comparison cannot catch regressions. The behaviour tests in decision 7 cover that.

**2. A separate `solid` branch, switched over in one merge.**
Work lands in `solid` as small reviewed PRs, each with a Netlify deploy preview. `master` keeps the React app until every screen is done. React and Solid islands in one build were rejected: both claim `.tsx`, they would need two routers and two UI libraries, and the app has only about 20 route files. While `solid` is open, `master` takes fixes only, and each fix is merged into `solid`.

**3. Bun installs and runs; Vite builds; Vitest tests.**
This ships first and alone, on the React app, so a Netlify problem is not mixed up with Solid. `bun.lock` replaces `package-lock.json`, `packageManager` pins the version, and `netlify.toml` sets `BUN_VERSION` and `bun run build`. The two Bun plugins for Solid found on npm predate Solid 2, and `vite-plugin-pwa` needs Vite, so Bun's bundler is not an option. Vitest stays because the tests use its mocking. Node 22.12 or newer remains necessary for Vite and Solid's tooling.

**4. Vite 8 arrives with Solid, not before.**
Solid's plugin requires Vite 8. The React app stays on Vite 7 until it is replaced, so no effort goes into upgrading a build that will be deleted.

**5. Package mapping.**

| Today | Solid 2 | Note |
|---|---|---|
| `react-router` | `@solidjs/router` 2 | Same URL table |
| `@tanstack/react-query` | `@tanstack/solid-query` 6 RC | Exact version pinned |
| `radix-ui`, `shadcn` | `@kobalte/core` 2 | Styled in `app/components/ui` |
| `react-day-picker` | `@kobalte/core` calendar | See decision 6 |
| `lucide-react` | `@lucide/solid` | Import icons one by one |
| `sonner` | `solid-sonner` | Also in `sync.ts` |
| `react-i18next` | small wrapper over `i18next` | Same keys and plurals |
| `next-themes` | none | Light only since design PR 1 |

TanStack Solid Router was considered; its Solid 2 version is still a release candidate, while Solid Router 2 is stable. TanStack Query is kept despite being a release candidate because `commitSyncedOp` depends on `cancelQueries` and `setQueryData`, and rewriting the cache would put the riskiest code at stake. If the RC blocks the work, the fallback is the same `QueryClient` from `@tanstack/query-core` with a small Solid adapter for the few query shapes the app uses.

**6. Kobalte's calendar for the month view and both date pickers.**
It must support a custom day cell (lines and moon), single and range selection, disabled future days and both languages. This is checked first in the UI phase. If it falls short, a month grid of our own on `date-fns` replaces it.

**7. A browser test suite written against the React app first.**
A small Playwright suite with a stubbed Supabase covers logging, undo, backfill, offline logging and sync, offline deep links, onboarding, sign-in callback, history and settings. It finds controls by role and accessible name in both languages, so it survives the new design. It must pass on React before Solid work starts, then on `solid`. Calendar marks and the sun label change on purpose and get new assertions. This also avoids depending on component tests in happy-dom, which the spike could not get working.

**8. Guards run before a protected screen renders.**
`requireAuth`, `requireOnboarded` and `requireUnonboarded` keep their logic but return a destination instead of throwing React Router's `redirect`. One guard component per layout reads the result and either renders its children or navigates with `replace`. The stored-session and onboarded-flag shortcuts stay synchronous, so the home page still opens offline.

**9. Storage and addresses are a fixed contract.**
All localStorage keys (`qadha:outbox`, `qadha:cache:*`, `qadha:onboarded:*`, `qadha_*`, `onboarding`, the Supabase session key and i18next's language key), their JSON formats, the `qadha-outbox` lock, `/sw.js`, the manifest `id` and every route path stay identical. A test loads storage written by the React build into the Solid build. This also makes rollback safe.

**10. The service worker setup gets simpler.**
React Router wrote `index.html` after the Vite build, hence the `buildEnd` workaround. With a plain Vite app `index.html` is a normal entry, so the plugin sees every file and the workaround goes away. The manifest link, icons, theme colour and loading skeleton move into `index.html`.

## What changed while building

- **Query adapter.** Decision 5's fallback was used: `@tanstack/query-core` (stable) with `createQuery` and `createInfiniteQuery` in `app/lib/queries/create-query.ts`. The Solid 2 release candidate suspends a screen until its data arrives and keeps old UI on a key change, while here logging must work before any count is known.
- **Native select and radio buttons** instead of Kobalte's: the phone's own picker, with keyboard and screen reader support included. `switch`, `card`, `separator` and `label` as separate components were not needed. Kobalte provides the sheet, alert dialog, tabs and calendar.
- **Kobalte's calendar passed** (decision 6). Its day button always prints only the number, so the lines and moon are drawn beside the button in the same cell. Its `readOnly` mode marks days as disabled for screen readers, so the home calendar uses single selection with nothing selected.
- **Dots instead of lines on the calendar.** The first Solid version drew one line per prayer, which hid how often a prayer was made up. The owner preferred an exact count, so each qadha is a dot again, now in its prayer's colour.
- **A failed onboarding check shows an error with a retry.** The React version sent an existing user on a new device through onboarding again when the profile could not be fetched, which could add the starting counts twice.
- **Onboarding and the sign-in callback save the language in use.** They always saved English, so Settings later switched Indonesian users to English.
- **Texts that were English only** are translated: the messages after adjusting counts, after a failed delete and when a log is refused by the server.
- **Size of the home screen's JavaScript:** 273 KB in 49 files with React, 200 KB in 16 files with Solid (gzip). What `index.html` loads first went from 148 KB to 107 KB.

## Risks / Trade-offs

- **Solid 2 has been stable only since November 2026, and Query for it is an RC** → pin exact versions, keep `bun.lock` committed, and upgrade in separate PRs.
- **React habits compile but behave wrongly in Solid** (destructured props, reading a signal right after setting it, writing signals during render) → treat Solid's development warnings as failures in the browser suite, and keep the package's own cheat sheet at hand in review.
- **Lost or doubled qadha during the switch** → outbox and sync code is carried over, with the cross-version storage test and the existing client-generated ids.
- **`solid` drifts from `master`** → feature freeze on `master` until the switch.
- **Bugs hidden by the simultaneous redesign** → decision 7, plus screenshots at 360 and 390 px in every PR.
- **Netlify may not detect the text lockfile** (its docs name `bun.lockb` only) → verify on a deploy preview; if needed, run `bun install --frozen-lockfile` in the build command.
- **Bundle size may not shrink** → record the initial JavaScript of both builds; investigate if Solid's is larger.

## Migration Plan

1. Merge design PR 1 and archive `per-prayer-day-log`.
2. Ship Bun and the browser suite on `master`.
3. Build the Solid app on the `solid` branch, phase by phase.
4. Test the update path from the React build to the Solid build, then merge `solid` into `master` with the owner's approval.
5. Users see the existing "update available" toast and switch when they tap Reload.

**Rollback:** republish the previous Netlify deploy. No database change is involved and the storage format is the same, so pending logs made in the Solid version still sync from the React version. Users get the rollback through the same update toast.
