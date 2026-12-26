import { omit } from "solid-js"
import type { ComponentProps } from "@solidjs/web"
import { cn } from "~/lib/utils"

type DivProps = ComponentProps<"div"> & { class?: string }

export function Card(props: DivProps) {
  const rest = omit(props, "class")
  return <div {...rest} class={cn("rounded-xl border border-border bg-card p-5 text-card-foreground", props.class)} />
}

export function Skeleton(props: DivProps) {
  const rest = omit(props, "class")
  return <div {...rest} class={cn("animate-pulse rounded-md bg-accent", props.class)} />
}
