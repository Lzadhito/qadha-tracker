import { useTranslation } from "react-i18next"
import { Minus, Plus } from "lucide-react"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"

const MAX_PAGES = 9999

interface PageCounterProps {
  label: string
  value: number
  onChange: (pages: number) => void
}

export function PageCounter({ label, value, onChange }: PageCounterProps) {
  const { t } = useTranslation()
  const set = (pages: number) =>
    onChange(Math.min(MAX_PAGES, Math.max(0, Math.trunc(pages) || 0)))

  return (
    <div className="flex items-center gap-2">
      <Button
        size="icon"
        variant="outline"
        className="h-11 w-11"
        disabled={value === 0}
        onClick={() => set(value - 1)}
        aria-label={t("habits.lessPages", { habit: label })}
      >
        <Minus className="h-4 w-4" />
      </Button>
      <Input
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_PAGES}
        value={value || ""}
        placeholder="0"
        onChange={(e) => set(Number(e.target.value))}
        aria-label={t("habits.pagesOf", { habit: label })}
        className="h-11 w-20 text-center"
      />
      <Button
        size="icon"
        variant="outline"
        className="h-11 w-11"
        onClick={() => set(value + 1)}
        aria-label={t("habits.morePages", { habit: label })}
      >
        <Plus className="h-4 w-4" />
      </Button>
      <span className="text-sm text-muted-foreground">{t("habits.pages")}</span>
    </div>
  )
}
