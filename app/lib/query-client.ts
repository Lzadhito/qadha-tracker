import { notifyManager, QueryClient } from "@tanstack/query-core"

// Shared so non-UI code (the outbox sync) can patch and invalidate the same cache.
export const queryClient = new QueryClient()

// Cache changes reach the screen in the same flush as signal writes. The default (a timeout) would
// show a synced log twice, or not at all, for a frame: see commitSyncedOp.
notifyManager.setScheduler(queueMicrotask)
