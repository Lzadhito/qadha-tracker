import { For } from "solid-js"
import { useLocation } from "@solidjs/router"
import { ListChecks, Sun } from "@lucide/solid"
import { t } from "~/lib/i18n"
import { cn } from "~/lib/utils"

const TABS = [
  { href: "/log", label: "nav.qadha", icon: Sun },
  { href: "/habits", label: "nav.habits", icon: ListChecks },
] as const

// Fixed to the bottom of every signed-in screen: the qadha log and the habit tracker.
export function BottomNav() {
  const location = useLocation()
  const current = () => (location.pathname.startsWith("/habits") ? "/habits" : "/log")

  return (
    <nav
      aria-label={t("nav.label")}
      class="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]"
    >
      <ul class="mx-auto grid max-w-lg grid-cols-2">
        <For each={TABS}>
          {(tab) => {
            const Icon = tab.icon
            return (
              <li>
                <a
                  href={tab.href}
                  aria-current={current() === tab.href ? "page" : undefined}
                  class={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    current() === tab.href ? "font-semibold text-secondary-foreground" : "text-muted-foreground"
                  )}
                >
                  <Icon class="size-6" />
                  {t(tab.label)}
                </a>
              </li>
            )
          }}
        </For>
      </ul>
    </nav>
  )
}
