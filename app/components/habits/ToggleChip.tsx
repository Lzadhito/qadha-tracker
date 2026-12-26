import type { ReactNode } from "react"
import { Check } from "lucide-react"
import { cn } from "~/lib/utils"

interface ToggleChipProps {
  pressed: boolean
  onClick: () => void
  className?: string
  children: ReactNode
}

export function ToggleChip({
  pressed,
  onClick,
  className,
  children,
}: ToggleChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 text-sm transition-colors",
        pressed
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border hover:bg-muted",
        className
      )}
    >
      {pressed && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      {children}
    </button>
  )
}
