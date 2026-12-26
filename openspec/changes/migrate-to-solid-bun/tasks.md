# Tasks

## 1. Clear the way

- [ ] 1.1 Archive the completed `per-prayer-day-log` change; verify `openspec validate --specs` passes and `qadha-logging` no longer lists the prayer-time selector
- [ ] 1.2 Merge design PR 1 (colours, font, button shapes, light only) into `master`; verify its tests, type check and build pass

## 2. Bun on the React app (PR to `master`)

- [ ] 2.1 Replace `package-lock.json` with `bun.lock`, pin `packageManager`, and remove `react-hook-form`, `@hookform/resolvers`, `zod` and `shadcn` (copying the rules still in use from `shadcn/tailwind.css` into `app.css`); verify `bun install --frozen-lockfile`, `bun run typecheck`, `bun run test` and `bun run build` pass
- [ ] 2.2 Set `BUN_VERSION`, the Node version and `bun run build` in `netlify.toml`; verify the deploy preview's log shows Bun installing from the lockfile and the preview opens
- [ ] 2.3 Switch `Dockerfile` to Bun for install and build and to a static file server with SPA fallback; verify the image serves `/` and `/settings`
- [ ] 2.4 Update the commands in `README.md`; verify each one runs as written

## 3. Behaviour suite on the React app (PR to `master`)

- [ ] 3.1 Add Playwright with a stubbed Supabase and a signed-in fixture, run by `bun run test:e2e` against the production build; verify a test that opens the home page passes
- [ ] 3.2 Cover one-tap log, undo from toast and card, backfill for one prayer, one day and a range, fasting log, and adjust remaining; verify all pass on React
- [ ] 3.3 Cover offline launch, offline deep link, offline log and undo followed by sync, and the update toast; verify all pass on React
- [ ] 3.4 Cover magic-link callback, onboarding for both genders, history filters, paging and delete, language switch, data export, account deletion against the stub, and sign-out; verify all pass on React
- [ ] 3.5 Save the localStorage of a React session with pending ops as a fixture and record the initial JavaScript size; verify both are committed with the suite

## 4. Solid foundation (PR to `solid`)

- [ ] 4.1 Create the `solid` branch; replace React, React Router and Vite 7 with Solid 2, Solid Router and Vite 8, with exact versions pinned; add `index.html` and the entry file; verify an empty shell builds and type checks
- [ ] 4.2 Move the PWA setup to a plain Vite build and drop the `buildEnd` workaround; verify the empty shell reopens offline and the manifest is unchanged
- [ ] 4.3 Add the `i18next` wrapper with a reactive `t` and `lang` on the page; verify a unit test covers plurals and switching language
- [ ] 4.4 Port `query-client.ts`, the outbox subscription and the query hooks, and switch the toast import in `sync.ts`; verify the existing unit tests pass without changed assertions
- [ ] 4.5 Add the route table with every current path, the three layouts and the guards; verify unit tests cover each guard's destination, and signed-out, not-onboarded and offline users land on the right path

## 5. Shared components (PR to `solid`)

- [ ] 5.1 Try Kobalte's calendar with custom day cells, single and range selection, disabled future days and both languages; verify a demo page shows all of them, or switch to the `date-fns` grid from design decision 6
- [ ] 5.2 Build only the components in use: button, input, label, card, separator, skeleton, radio group, select, switch, tabs, sheet, alert dialog, toaster, calendar; verify keyboard use and focus return for the sheet, dialog and select in browser tests
- [ ] 5.3 Build the sun button and prayer band from the "Tombol matahari" design; verify a 44 px touch area, 4.5:1 text contrast and the spoken label in both languages

## 6. Qadha page (PR to `solid`)

- [ ] 6.1 Build the header, prayer bands, fasting card and pending-sync notice, including loading, paid-off and all-paid-off states; verify the logging, undo and offline browser tests pass
- [ ] 6.2 Build the day sheet, single-prayer sheet and fasting sheet; verify the backfill and fasting browser tests pass
- [ ] 6.3 Build the calendar with prayer lines, the fasting moon and the day entries sheet; verify unit tests cover every scenario in the `qadha-calendar` delta and browser tests cover opening a day and an entry
- [ ] 6.4 Attach screenshots of all states at 360 and 390 px in both languages to the PR; verify the owner approves them

## 7. Other screens (PR to `solid`)

- [ ] 7.1 Build sign-in, sign-up and the callback; verify the magic-link and Google callback browser tests pass
- [ ] 7.2 Build the six onboarding steps; verify the onboarding tests pass and the computed baseline matches the React version for the same answers
- [ ] 7.3 Build history and entry detail; verify the filter, paging and delete tests pass
- [ ] 7.4 Build settings, data and privacy, about and the adjust sheet; verify the settings, language and sign-out tests pass
- [ ] 7.5 Attach screenshots at 360 and 390 px in both languages to the PR; verify the owner approves them

## 8. Switch over

- [ ] 8.1 Remove leftover React packages and files (`react-router.config.ts`, `components.json`); verify no `react` import or dependency remains and all checks pass
- [ ] 8.2 Update the stack table and commands in `README.md` and the stack section of `docs/Tech Plan.md`; verify they match `package.json`
- [ ] 8.3 Open the Solid build on top of the React build's storage and service worker; verify every scenario in `device-data-continuity`, then go back to the React build and verify pending logs still sync
- [ ] 8.4 Compare initial JavaScript size with the recorded React size; verify the numbers are in the PR and any increase is explained
- [ ] 8.5 Check the deploy preview on a real Android phone: install, log, undo, offline, update; verify with the owner before merging `solid` into `master`

## Workflow follow-up

- Archive this change after the switch is live and stable.
- Start the habit tracker, with the bottom navigation, on the Solid codebase.
