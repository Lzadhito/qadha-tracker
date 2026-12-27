import { createUniqueId, For, omit } from "solid-js"
import type { ComponentProps, JSX } from "@solidjs/web"
import { cn } from "~/lib/utils"

const control =
  "h-11 min-w-0 rounded-md border border-input bg-background px-3 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"

// A label above (or, inline, beside) the control it names.
export function Field(props: { label: string; inline?: boolean; children: (id: string) => JSX.Element }) {
  const id = createUniqueId()
  return (
    <div class={props.inline ? "flex items-center gap-3" : "space-y-1.5"}>
      <label for={id} class={cn("block text-sm font-medium", props.inline && "w-36 shrink-0")}>
        {props.label}
      </label>
      {props.children(id)}
    </div>
  )
}

export function Input(props: ComponentProps<"input"> & { class?: string }) {
  const rest = omit(props, "class")
  return <input {...rest} class={cn(control, "w-full", props.class)} />
}

// The phone's own picker: familiar, and keyboard and screen reader support come with it.
export function Select<T extends string>(props: {
  id?: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <select
      id={props.id}
      class={cn(control, "w-full")}
      value={props.value}
      onChange={(e) => props.onChange(e.currentTarget.value as T)}
    >
      <For each={props.options} keyed={(o) => o.value}>
        {(option) => (
          <option value={option().value} selected={option().value === props.value}>
            {option().label}
          </option>
        )}
      </For>
    </select>
  )
}

// One choice of a group.
export function Radio(props: {
  name: string
  label: string
  checked: boolean
  onSelect: () => void
}) {
  return (
    <label class="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input
        type="radio"
        name={props.name}
        checked={props.checked}
        onChange={() => props.onSelect()}
        class="size-5 shrink-0 accent-primary"
      />
      {props.label}
    </label>
  )
}
