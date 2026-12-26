import { createSignal } from "solid-js"
import * as AlertDialog from "@kobalte/core/alert-dialog"
import { t } from "~/lib/i18n"
import { Button, buttonVariants } from "./button"
import { cn } from "~/lib/utils"

// A button that asks before doing something that can't be undone.
export function ConfirmButton(props: {
  label: string
  disabled?: boolean
  title: string
  description: string
  confirmLabel: string
  busyLabel?: string
  onConfirm: () => Promise<unknown>
}) {
  const [open, setOpen] = createSignal(false)
  const [busy, setBusy] = createSignal(false)

  const confirm = async () => {
    setBusy(true)
    try {
      await props.onConfirm()
    } finally {
      setBusy(false)
      setOpen(false)
    }
  }

  return (
    <AlertDialog.Root open={open()} onOpenChange={setOpen}>
      <AlertDialog.Trigger
        disabled={props.disabled}
        class={cn(buttonVariants({ variant: "outline-destructive" }), "w-full")}
      >
        {props.label}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay class="fixed inset-0 z-50 bg-black/50 data-[closed]:animate-out data-[closed]:fade-out-0 data-[expanded]:animate-in data-[expanded]:fade-in-0" />
        <div class="fixed inset-0 z-50 grid place-items-center p-4">
          <AlertDialog.Content class="w-full max-w-sm space-y-4 rounded-2xl bg-background p-5 shadow-lg outline-none data-[closed]:animate-out data-[closed]:fade-out-0 data-[closed]:zoom-out-95 data-[expanded]:animate-in data-[expanded]:fade-in-0 data-[expanded]:zoom-in-95">
            <AlertDialog.Title class="text-lg font-bold">{props.title}</AlertDialog.Title>
            <AlertDialog.Description class="text-sm text-muted-foreground">
              {props.description}
            </AlertDialog.Description>
            <div class="flex gap-3">
              <AlertDialog.CloseButton
                aria-label={t("common.cancel")}
                class={cn(buttonVariants({ variant: "outline" }), "flex-1")}
              >
                {t("common.cancel")}
              </AlertDialog.CloseButton>
              <Button variant="destructive" class="flex-1" disabled={busy()} onClick={confirm}>
                {busy() ? (props.busyLabel ?? props.confirmLabel) : props.confirmLabel}
              </Button>
            </div>
          </AlertDialog.Content>
        </div>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
