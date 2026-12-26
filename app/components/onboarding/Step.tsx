import { Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import { Button, buttonVariants } from "~/components/ui/button"
import { t } from "~/lib/i18n"
import { cn } from "~/lib/utils"

// One onboarding question: header, answers, then back and next.
export function Step(props: {
  title: string
  subtitle: string
  back?: string
  backLabel?: string
  nextLabel?: string
  busy?: boolean
  onNext: () => void
  children: JSX.Element
}) {
  return (
    <>
      <header class="bg-secondary">
        <div class="mx-auto max-w-lg px-5 pt-5 pb-5">
          <h1 class="text-3xl font-bold tracking-tight">{props.title}</h1>
          <p class="mt-1">{props.subtitle}</p>
        </div>
      </header>
      <div class="mx-auto max-w-lg space-y-6 px-5 py-6">
        {props.children}
        <div class="flex gap-3">
          <Show when={props.back}>
            {(back) => (
              <a href={back()} class={cn(buttonVariants({ variant: "outline" }), "flex-1")}>
                {props.backLabel ?? t("common.back")}
              </a>
            )}
          </Show>
          <Button class="flex-1" disabled={props.busy} onClick={() => props.onNext()}>
            {props.nextLabel ?? t("common.next")}
          </Button>
        </div>
      </div>
    </>
  )
}

export function Total(props: { label: string; value: number; note?: string; children?: JSX.Element }) {
  return (
    <div class="rounded-xl bg-muted p-5">
      <p class="text-sm">{props.label}</p>
      <p class="text-3xl font-bold tracking-tight">{props.value.toLocaleString()}</p>
      <Show when={props.note}>
        <p class="text-sm text-muted-foreground">{props.note}</p>
      </Show>
      {props.children}
    </div>
  )
}
