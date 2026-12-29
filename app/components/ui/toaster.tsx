import { Toaster as Sonner } from "solid-sonner"

export function Toaster() {
  return (
    <Sonner
      theme="light"
      // Toasts sit above the bottom nav (about 4.5rem tall) instead of covering it.
      offset={{ bottom: "calc(5.5rem + env(safe-area-inset-bottom))" }}
      mobileOffset={{ bottom: "calc(5.5rem + env(safe-area-inset-bottom))", left: "16px", right: "16px" }}
      style={{
        "--normal-bg": "var(--popover)",
        "--normal-text": "var(--popover-foreground)",
        "--normal-border": "var(--border)",
        "--border-radius": "var(--radius)",
        "font-family": "inherit",
      }}
    />
  )
}
