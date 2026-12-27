import { Toaster as Sonner } from "solid-sonner"

export function Toaster() {
  return (
    <Sonner
      theme="light"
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
