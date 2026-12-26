## Decisions

- **Habits stay in `localStorage`, keyed by user id.** Addiction data is sensitive, and the app already keeps sensitive personal data off the server. The cost is that habits don't follow the user to another device, and clearing browser data deletes them. Sync would need a new table, RLS and outbox operations.
- **Days use the WIB day key**, the same boundary as the ledgers.
- **An addiction stores its start day, not a count**, so the count needs no daily action. A relapse moves the start day to today and keeps the longest streak.
- **The bar shows only on the two tab pages.** Settings and History keep their back control.
