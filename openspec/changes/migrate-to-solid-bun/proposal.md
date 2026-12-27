# Proposal

## Why

The app is moving from React to Solid 2, with Bun as the package manager and script runner. This is a deliberate choice of stack by the owner, not a fix for a user-facing problem. It is best done now: the new "Langit pastel" design and the habit tracker are both about to add screens, and any screen built in React first would be written twice.

## What Changes

- npm is replaced by Bun for installing packages and running scripts, locally and on Netlify. Vite stays the bundler and Vitest stays the test runner.
- React, React Router, Radix/shadcn and their helpers are replaced by Solid 2, Solid Router and Kobalte. The app stays a static, client-only PWA on Netlify that talks directly to Supabase.
- Every existing screen is rewritten once, directly in the chosen "Tombol matahari" design. This absorbs design PR 2 (Qadha page) and PR 3 (other screens). Design PR 1 (colours, font, button shapes, light mode only) ships first in React and its CSS carries over.
- The prayer button becomes a sun in that prayer's sky colour, and the calendar marks a day with one coloured line per prayer and a moon for fasting, instead of dots or a number.
- Users keep their sign-in, unsynced logs, language and on-device profile when they update. All URLs stay the same.
- Unused packages are removed: `react-hook-form`, `@hookform/resolvers` and `zod` are never imported, and `shadcn` only supplies one stylesheet.

Out of scope: the habit tracker and bottom navigation (they follow, built in Solid), database changes, server rendering, a Bun server or Bun workers.

## Capabilities

### New Capabilities

- `device-data-continuity`: what is kept on the user's device and which links keep working when the app is updated to a new version.

### Modified Capabilities

- `qadha-calendar`: a marked day shows which prayers were made up, and whether a fast was, instead of one dot per qadha or a number.
- `qadha-logging`: the `+Qadha` control is a sun-shaped button with a spoken label.

`offline-app-shell`, `pwa-install` and `home-navigation` do not change. They are acceptance criteria for the rewrite.

## Impact

- **Rewritten**: `app/root.tsx`, `app/routes.ts`, everything in `app/routes` and `app/components`, `app/hooks`, and the hooks in `app/lib/queries`.
- **Kept**: the plain TypeScript in `app/lib` (outbox, sync, calculations, dates, Supabase client, local profile), both locale files, `app.css` tokens, `db/`, `supabase/`, and the existing tests.
- **Config**: `package.json`, `bun.lock` (replaces `package-lock.json`), `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `netlify.toml`, `Dockerfile`, `README.md`. `react-router.config.ts` and `components.json` are removed.
- **Other work**: no new React screens should start. The habit tracker starts after the Solid version is live.
