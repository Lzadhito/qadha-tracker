import { onSettled, Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import { ArrowLeft } from "@lucide/solid"
import { updateWhileNotFound } from "~/lib/app-update"
import { t } from "~/lib/i18n"
import { Button, buttonVariants } from "./ui/button"
import { Skeleton } from "./ui/surface"

// A screen other than home: green header with a way back, then the content.
export function Page(props: { title: string; back?: string; children: JSX.Element }) {
  return (
    <>
      <header class="bg-secondary">
        <div class="mx-auto max-w-lg px-5 pt-2 pb-4">
          <Show when={props.back}>
            {(back) => (
              <a
                href={back()}
                class="-ml-1 inline-flex h-11 items-center gap-1.5 rounded-lg px-1 font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-foreground"
              >
                <ArrowLeft class="size-5" />
                {t("common.back")}
              </a>
            )}
          </Show>
          <h1 class="text-3xl font-bold tracking-tight">{props.title}</h1>
        </div>
      </header>
      <div class="mx-auto max-w-lg space-y-6 px-5 py-5">{props.children}</div>
    </>
  )
}

export function LoadingScreen() {
  return (
    <div>
      <div class="h-36 bg-secondary" />
      <div class="mx-auto max-w-lg space-y-3 p-5">
        <Skeleton class="h-16" />
        <Skeleton class="h-16" />
        <Skeleton class="h-16" />
      </div>
    </div>
  )
}

export function ErrorScreen(props: { error: unknown }) {
  onSettled(() => console.error(props.error))
  return (
    <div class="mx-auto max-w-sm space-y-4 px-5 py-20 text-center">
      <p>{t("common.loadFailed")}</p>
      <Button onClick={() => location.reload()}>{t("common.retry")}</Button>
    </div>
  )
}

export function NotFound() {
  onSettled(updateWhileNotFound)
  return (
    <div class="mx-auto max-w-sm space-y-4 px-5 py-20 text-center">
      <h1 class="text-2xl font-bold">404</h1>
      <p>{t("common.notFound")}</p>
      <a href="/log" class={buttonVariants()}>
        {t("common.home")}
      </a>
    </div>
  )
}
