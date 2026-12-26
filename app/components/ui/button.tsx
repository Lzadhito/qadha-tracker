import { merge, omit } from "solid-js"
import type { ComponentProps } from "@solidjs/web"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "~/lib/utils"

// Raised buttons sit on a 3px edge and sink onto it when pressed.
const raised =
  "shadow-[0_3px_0_var(--edge)] active:translate-y-0.5 active:shadow-[0_1px_0_var(--edge)] disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"

// Also for links that look like a button: <a class={buttonVariants({ variant })}>.
// Buttons are drawn 34px tall; the ::after keeps the touch target at 44px.
export const buttonVariants = cva(
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: cn(raised, "bg-primary text-primary-foreground [--edge:var(--primary-edge)]"),
        destructive: cn(raised, "bg-destructive text-white [--edge:var(--destructive-edge)]"),
        outline: cn(
          raised,
          "border border-soft-edge bg-background text-secondary-foreground [--edge:var(--soft-edge)] hover:bg-accent disabled:border-transparent"
        ),
        "outline-destructive": cn(
          raised,
          "border border-destructive/50 bg-background text-destructive [--edge:var(--destructive-soft-edge)] hover:bg-destructive/10 disabled:border-transparent"
        ),
        secondary: cn(raised, "bg-secondary text-secondary-foreground [--edge:var(--soft-edge)]"),
        ghost: "hover:bg-accent hover:text-accent-foreground disabled:opacity-50",
      },
      size: {
        default: "h-[34px] px-3.5 after:absolute after:inset-x-0 after:-inset-y-1.5 has-[>svg]:px-3",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
)

export function Button(props: ComponentProps<"button"> & { class?: string } & VariantProps<typeof buttonVariants>) {
  const rest = merge({ type: "button" as const }, omit(props, "class", "variant", "size"))
  return (
    <button {...rest} class={cn(buttonVariants({ variant: props.variant, size: props.size }), props.class)} />
  )
}
