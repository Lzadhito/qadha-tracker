import { createEffect, createMemo, createSignal, onSettled, untrack, type Accessor } from "solid-js"
import {
  InfiniteQueryObserver,
  QueryObserver,
  type DefaultError,
  type InfiniteData,
  type InfiniteQueryObserverOptions,
  type InfiniteQueryObserverResult,
  type QueryKey,
  type QueryObserverOptions,
  type QueryObserverResult,
} from "@tanstack/query-core"
import { queryClient } from "~/lib/query-client"

// TanStack Query for Solid, on the stable query-core. The official Solid 2 adapter suspends the
// screen until data arrives; here recording must never wait, so a query without data simply
// reads as undefined.
// ponytail: covers the two query shapes this app has. Move to @tanstack/solid-query if more are needed.

interface Observer<Result> {
  setOptions(options: never): void
  getOptimisticResult(options: never): Result
  subscribe(listener: () => void): () => void
}

function observe<Result>(options: Accessor<object>, create: (options: never) => Observer<Result>): Accessor<Result> {
  const defaulted = createMemo(
    () => ({ ...queryClient.defaultQueryOptions(options() as never), _optimisticResults: "optimistic" }) as never
  )
  const observer = create(untrack(defaulted))
  const [version, setVersion] = createSignal(0)
  const changed = () => void setVersion((v) => v + 1)

  createEffect(defaulted, (next) => observer.setOptions(next), { defer: true })
  onSettled(() => {
    const unsubscribe = observer.subscribe(changed)
    changed()
    return unsubscribe
  })
  // Reading through the options as well gives the new key's result at once when the key changes.
  return createMemo(() => {
    version()
    return observer.getOptimisticResult(defaulted())
  })
}

export function createQuery<Data>(options: Accessor<QueryObserverOptions<Data>>): Accessor<QueryObserverResult<Data>> {
  return observe(options, (initial) => new QueryObserver<Data>(queryClient, initial))
}

export function createInfiniteQuery<Page>(
  options: Accessor<InfiniteQueryObserverOptions<Page, DefaultError, InfiniteData<Page, number>, QueryKey, number>>
): Accessor<InfiniteQueryObserverResult<InfiniteData<Page, number>>> {
  return observe(
    options,
    (initial) =>
      new InfiniteQueryObserver<Page, DefaultError, InfiniteData<Page, number>, QueryKey, number>(queryClient, initial)
  )
}
