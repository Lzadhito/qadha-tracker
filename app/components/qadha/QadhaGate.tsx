import { createMemo, Errored, Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import { ErrorScreen } from "~/components/screens"
import { buttonVariants } from "~/components/ui/button"
import { hasQadha } from "~/lib/guards"
import { t } from "~/lib/i18n"
import { cn } from "~/lib/utils"

// What the Qadha tab shows until qadha is set up.
function QadhaIntro() {
  return (
    <div class="mx-auto max-w-lg">
      <header class="bg-secondary px-5 pt-10 pb-6">
        <h1 class="text-3xl font-bold tracking-tight">{t("qadhaIntro.title")}</h1>
        <p class="mt-1">{t("qadhaIntro.subtitle")}</p>
      </header>
      <div class="space-y-4 px-5 py-6 leading-relaxed">
        <p>{t("qadhaIntro.body")}</p>
        <p class="text-sm text-muted-foreground">{t("qadhaIntro.private")}</p>
        <a href="/onboarding/basics" class={cn(buttonVariants(), "flex w-full")}>
          {t("qadhaIntro.start")}
        </a>
      </div>
    </div>
  )
}

function Gate(props: { children: JSX.Element }) {
  const setUp = createMemo(() => hasQadha())
  return (
    <Show when={setUp()} fallback={<QadhaIntro />}>
      {props.children}
    </Show>
  )
}

// A failed check stays inside the tab, so the habits tab is still one tap away.
export function QadhaGate(props: { children: JSX.Element }) {
  return (
    <Errored fallback={(error) => <ErrorScreen error={error()} />}>
      <Gate>{props.children}</Gate>
    </Errored>
  )
}
