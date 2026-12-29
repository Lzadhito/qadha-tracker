import { For } from "solid-js"
import { useLocation } from "@solidjs/router"
import { SquareCheck } from "@lucide/solid"
import { t } from "~/lib/i18n"
import { cn } from "~/lib/utils"

// The arch of a mosque door.
function Arch(props: { class?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={props.class}
    >
      <path d="M4 21V11c0-4 4-5 8-9 4 4 8 5 8 9v10" />
      <path d="M9 21v-6a3 3 0 0 1 6 0v6" />
    </svg>
  )
}

const TABS = [
  { href: "/habits", label: "nav.habits", icon: SquareCheck },
  { href: "/log", label: "nav.qadha", icon: Arch },
] as const

// The tab last looked at: settings belongs to neither, so it keeps this one lit and returns to it.
let tab: (typeof TABS)[number]["href"] = "/habits"
export const lastTab = () => tab

// Fixed to the bottom of every signed-in screen: the habit tracker and the qadha log.
export function BottomNav() {
  const location = useLocation()
  const current = () => {
    if (/^\/(log|history)/.test(location.pathname)) tab = "/log"
    else if (location.pathname.startsWith("/habits")) tab = "/habits"
    return tab
  }

  return (
    <nav
      aria-label={t("nav.label")}
      class="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]"
    >
      <ul class="mx-auto grid max-w-lg grid-cols-2 px-10 pt-1">
        <For each={TABS}>
          {(tab) => {
            const Icon = tab.icon
            return (
              <li>
                <a
                  href={tab.href}
                  aria-current={current() === tab.href ? "page" : undefined}
                  class={cn(
                    "flex min-h-16 flex-col items-center justify-center gap-0.5 text-[13px] font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    current() === tab.href ? "font-semibold text-secondary-foreground" : "text-muted-foreground"
                  )}
                >
                  <span
                    class={cn(
                      "grid h-7 w-[50px] place-items-center rounded-full transition-colors",
                      current() === tab.href && "bg-secondary"
                    )}
                  >
                    <Icon class="size-5" />
                  </span>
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
