import { For } from "solid-js"
import type { JSX } from "@solidjs/web"
import { useLocation } from "@solidjs/router"

const STEPS = ["why", "basics", "baligh", "prayers", "fasting", "menstruation", "review"]

export default function OnboardingLayout(props: { children?: JSX.Element }) {
  const location = useLocation()
  const step = () => STEPS.indexOf(location.pathname.split("/").pop() ?? "")

  return (
    <main>
      <div class="bg-secondary pt-4" aria-hidden="true">
        <div class="mx-auto flex max-w-lg gap-1.5 px-5">
          <For each={STEPS}>
            {(_, i) => <span class={["h-1.5 flex-1 rounded-full", i() <= step() ? "bg-primary" : "bg-background"]} />}
          </For>
        </div>
      </div>
      {props.children}
    </main>
  )
}
