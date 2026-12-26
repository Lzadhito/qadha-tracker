-- A Postgres view runs with its owner's rights by default, so these two skipped the row-level
-- security of the ledgers and showed every user's balances. Run them as the calling user instead.
ALTER VIEW "prayer_remaining" SET (security_invoker = on);
ALTER VIEW "fasting_remaining" SET (security_invoker = on);
