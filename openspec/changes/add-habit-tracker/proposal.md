## Why

The app is growing from a qadha tracker into a broader Muslim tracker. The first step is a page for daily habits: addiction-free days, on-time prayers, reading Quran, reading books and tidying the house.

## What Changes

- Add a Habits page at `/habits` with one section per habit, a seven-day strip to fill in past days, and streaks.
- Add a bottom navigation bar with two tabs, Qadha and Habits. This reverses the earlier "no tab navigation" rule.
- Include habits in the JSON export and remove them when the account is deleted.
- Out of scope: syncing habits between devices, reminders, prayer-time calculation.

## Capabilities

### New Capabilities

- `habit-tracker`: recording habits and showing streaks.

### Modified Capabilities

- `home-navigation`: a bottom navigation bar replaces the "no tab navigation" requirement.

## Impact

- UI: new `habits.tsx` route, `BottomNav.tsx` and `components/habits/`; toasts move up to clear the bar.
- Logic: `app/lib/habits.ts` and `app/lib/habits-store.ts`.
- No database, API or sync changes.
