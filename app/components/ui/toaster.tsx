import { Toaster as Sonner } from "solid-sonner"

export function Toaster() {
  return (
    <Sonner
      theme="light"
      offset={{ bottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
      mobileOffset={{ bottom: "calc(1.25rem + env(safe-area-inset-bottom))", left: "16px", right: "16px" }}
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
