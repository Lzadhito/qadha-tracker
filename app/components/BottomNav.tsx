import { NavLink } from "react-router"
import { useTranslation } from "react-i18next"
import { ListChecks, MoonStar } from "lucide-react"
import { cn } from "~/lib/utils"

const TABS = [
  { to: "/log", labelKey: "nav.qadha", icon: MoonStar },
  { to: "/habits", labelKey: "nav.habits", icon: ListChecks },
]

export const TAB_PATHS = TABS.map((tab) => tab.to)

export function BottomNav() {
  const { t } = useTranslation()
  return (
    <nav
      aria-label={t("nav.main")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex h-16 max-w-lg">
        {TABS.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                "flex flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
                isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )
            }
          >
            <Icon className="h-5 w-5" aria-hidden />
            {t(labelKey)}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
