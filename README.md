# Istiqamah

A habit tracker for Muslims, with an optional tracker for missed (*qadha*) prayers and Ramadan fasts.

> **Fiqh basis:** Built on the **jumhur** (majority) position that qadha is obligatory for all missed prayers. Note: Ibn Taymiyyah held that prayers missed out of deliberate neglect require repentance rather than make-up — this app does not implement that view.

Production: https://istiqamah.lzadhito.com (hosted on Netlify). In Supabase → Authentication → URL Configuration, set the Site URL to this address and add `https://istiqamah.lzadhito.com/auth/callback` to Redirect URLs.

## Features

- **Habits** — the home screen: checklists, counts, "free from" streaks, daily chores, and shared habits
- **Welcome** — a new user picks their first habits
- **Qadha setup** — optional, offered the first time the Qadha tab is opened: enter birth year, gender, *baligh* age, menstruation averages (for women), and missed-prayer / fasting phases to calculate your baseline debt
- **Daily log** — mark each of the 5 prayers as qadha'd today; log fasting qadha
- **Bulk actions** — log all 5 prayers in one tap, or log remaining prayers for the day
- **Adjust remaining** — manually correct prayer/fasting counts at any time
- **History** — browse past log entries
- **ETA estimate** — shows how many days/months/years of qadha remain
- **Offline-capable PWA** — installable on mobile

## Habits filled in by other apps

Three habits tick themselves (`app/lib/habit-links.ts`). They can still be ticked by hand, and a day you untick stays that way.

Nobody has to set them up: the first time the Habits page opens and the other app reports days, the habit is added with its whole history. That happens once per habit and account (`habit_imports`, from `supabase/migrations/12_habit_imports.sql`), so a habit you remove is not added again. Until that migration has run, the habits must be added by hand and get the last 14 days. Deploy the other apps first: an older Nafahat answers with 31 days at most, and that would be recorded as the whole history.

| Habit | Done on a day with | Needs |
|---|---|---|
| Workout | a finished session or class in Side Quest | Side Quest's `workout-days` function (another address: `VITE_SIDE_QUEST_DAYS_URL`) |
| Learn Arabic | a finished vocabulary lesson in Nafahat | nothing to set up |
| Learn sirah | a sirah letter finished for the first time in Nafahat | the same |

Every signed-in user who opens the Habits page is looked up. The other app receives this app's access token, checks it with this Supabase project and looks the person up by their Google email. It answers with dates only. If a habit is shared with a group, its members see those days like any other mark.

## Tech Stack

| Layer | Library |
|---|---|
| Framework | Solid 2, Solid Router (client-only) |
| UI | Tailwind CSS v4, Kobalte |
| Auth + DB | Supabase (Postgres) |
| State | TanStack Query core v5, with a small Solid adapter in `app/lib/queries/create-query.ts` |
| i18n | i18next |
| Testing | Vitest, Playwright |
| Tooling | Bun, Vite 8 |

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) 1.4+ (package manager and script runner)
- Node.js 22.12+ (Vite and the test runners run on it)
- A [Supabase](https://supabase.com) project

### Setup

```bash
bun install
```

Create `.env` (or `.env.local`):

```env
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

### Run

```bash
bun run dev
```

### Build

```bash
bun run build
bun run start     # http://localhost:4173, same routing as Netlify
```

### Test

```bash
bun run test      # not `bun test`, which is Bun's own runner
```

Browser tests run the production build in Chromium, in Indonesian and English, with Supabase stubbed:

```bash
bunx playwright install chromium   # once
bun run test:e2e
```

### Test the PWA locally

The service worker only exists in production builds (it is off in `bun run dev`), and the app
needs its Supabase env vars at build time.

```bash
bun run build
bun run start
```

Open http://localhost:4173, let it load once, then in DevTools > Application check
*Manifest* and *Service Workers*. Tick **Offline** in the Network tab and reload: the app should
still open, and logging a prayer should queue until you go back online.

## Privacy — What Stays on Your Device

Some personal data is intentionally **never sent to the database**. It is stored only in `localStorage` on the user's browser:

| Data | Storage | Reason |
|---|---|---|
| Gender | `localStorage` | Sensitive personal attribute |
| Name | `localStorage` | Optional display name, not needed server-side |
| Birth year | `localStorage` | Sensitive personal attribute |
| *Baligh* age + certainty | `localStorage` | Sensitive personal attribute |
| Average menstruation cycle length | `localStorage` | Sensitive health data |
| Average period duration (days) | `localStorage` | Sensitive health data |
| Average period days in Ramadan | `localStorage` | Sensitive health data |
| Prayer phases (start/end year, missed %) | `localStorage` | Onboarding input, only needed for baseline calculation |
| Fasting phases (start/end year, days missed) | `localStorage` | Onboarding input, only needed for baseline calculation |

> **Note:** localStorage is device-specific. On a new device, personal data and phase inputs will be absent — the app falls back to sensible defaults. The computed balances in Supabase are unaffected.

**What is stored in Supabase:**

| Data | Table |
|---|---|
| Per-prayer running balance (baseline + qadha logs) | `prayer_ledger` |
| Fasting running balance | `fasting_ledger` |

Only the computed outputs of onboarding (the baseline counts) are stored in Supabase — not the inputs used to derive them. Clearing `localStorage` loses the original phase configuration but does not affect logged balances.

## License

MIT — see [LICENSE](LICENSE).
