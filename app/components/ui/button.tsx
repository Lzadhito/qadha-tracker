import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "~/lib/utils"

// Raised buttons sit on a 3px edge and sink onto it when pressed.
const raised =
  "shadow-[0_3px_0_var(--edge)] active:translate-y-0.5 active:shadow-[0_1px_0_var(--edge)] disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"

// Buttons are drawn 34px tall; the ::after keeps the touch target at 44px.
const touchTarget = "after:absolute after:inset-x-0 after:-inset-y-[5px]"

const buttonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: cn(raised, "bg-primary text-primary-foreground [--edge:var(--primary-edge)]"),
        destructive: cn(
          raised,
          "bg-destructive text-white [--edge:var(--destructive-edge)] focus-visible:ring-destructive/20"
        ),
        outline: cn(
          raised,
          "border border-soft-edge bg-background text-secondary-foreground [--edge:var(--soft-edge)] hover:bg-accent disabled:border-transparent"
        ),
        "outline-destructive": cn(
          raised,
          "border border-destructive/50 bg-background text-destructive [--edge:var(--destructive-soft-edge)] hover:bg-destructive/10 focus-visible:ring-destructive/20 disabled:border-transparent"
        ),
        secondary: cn(raised, "bg-secondary text-secondary-foreground [--edge:var(--soft-edge)]"),
        ghost: "hover:bg-accent hover:text-accent-foreground disabled:opacity-50",
        link: "text-primary underline-offset-4 hover:underline disabled:opacity-50",
      },
      size: {
        default: cn(touchTarget, "h-[34px] px-3.5 has-[>svg]:px-3"),
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: cn(touchTarget, "h-[34px] px-3 has-[>svg]:px-2.5"),
        lg: "h-11 px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
