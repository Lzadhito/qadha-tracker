import type { JSX } from "@solidjs/web"
import * as Dialog from "@kobalte/core/dialog"
import { X } from "@lucide/solid"
import { t } from "~/lib/i18n"

// A dialog that slides up from the bottom of the screen.
export function Sheet(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  children: JSX.Element
}) {
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay class="fixed inset-0 z-50 bg-black/50 data-[closed]:animate-out data-[closed]:fade-out-0 data-[expanded]:animate-in data-[expanded]:fade-in-0" />
        <Dialog.Content class="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[92svh] max-w-lg overflow-y-auto rounded-t-2xl bg-background pb-[env(safe-area-inset-bottom)] shadow-lg outline-none data-[closed]:animate-out data-[closed]:duration-200 data-[closed]:slide-out-to-bottom data-[expanded]:animate-in data-[expanded]:duration-300 data-[expanded]:slide-in-from-bottom">
          <div class="flex items-center justify-between gap-2 pt-3 pr-2 pl-5">
            <Dialog.Title class="text-lg font-bold">{props.title}</Dialog.Title>
            <Dialog.CloseButton
              aria-label={t("common.close")}
              class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <X class="size-5" />
            </Dialog.CloseButton>
          </div>
          <div class="space-y-4 px-5 pt-2 pb-6">{props.children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
