# Habit reminders: setup

Run these from the repository folder, in this order. `YOUR-PROJECT-REF` is the first part of the
project's Supabase address. Steps 1 to 4 are enough to try a notification on
a phone.

1. Make the push keys (once; keep the private one to yourself):

   ```bash
   bunx web-push generate-vapid-keys
   ```

2. Sign in to Supabase:

   ```bash
   bunx supabase login
   ```

3. Save the keys, with the two values from step 1:

   ```bash
   bunx supabase secrets set VAPID_PUBLIC_KEY=<public> VAPID_PRIVATE_KEY=<private> --project-ref YOUR-PROJECT-REF
   ```

4. Deploy the sender:

   ```bash
   bunx supabase functions deploy send-reminders --project-ref YOUR-PROJECT-REF --no-verify-jwt --use-api
   ```

   Then open `/push-test.html` of the site on each phone. On an iPhone, add it to the Home Screen first
   and open it from there.

5. In the SQL Editor, run `supabase/migrations/14_habit_reminders.sql`.

6. In the SQL Editor, run `supabase/setup/reminders_cron.sql`, with your project reference in it. It turns on the every-minute clock.

To stop the clock: `SELECT cron.unschedule('habit-reminders');`
