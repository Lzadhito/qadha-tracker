import type { JSX } from "@solidjs/web"
import { For, Show } from "solid-js"
import { ChevronLeft, Check, Minus, Plus } from "@lucide/solid"
import type { HabitGroup, HabitMember } from "~/lib/habits"
import { t } from "~/lib/i18n"
import { cn } from "~/lib/utils"

export const focusRing = "outline-none focus-visible:ring-[3px] focus-visible:ring-foreground"

// The pastel fills of the habit cards, each with the edge its raised controls sit on.
export const TINTS = [
  { fill: "#CDE9F8", edge: "#94C6E4" },
  { fill: "#FFEDB3", edge: "#E3BE57" },
  { fill: "#F8D8E1", edge: "#E5A9BC" },
  { fill: "#FFD3BD", edge: "#EDA583" },
  { fill: "#CFD3F3", edge: "#A3A9DE" },
]
export type Tint = (typeof TINTS)[number]
export const tintAt = (index: number) => TINTS[index % TINTS.length]

export const inputClass =
  "h-[46px] w-full min-w-0 rounded-xl border-2 border-transparent bg-muted px-3 text-base font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground focus-visible:border-primary"

export function Label(props: { for?: string; id?: string; class?: string; children: JSX.Element }) {
  return (
    <Show
      when={props.for}
      fallback={
        <h2 id={props.id} class={cn("text-[15px] font-bold", props.class)}>
          {props.children}
        </h2>
      }
    >
      <label for={props.for} class={cn("block text-[15px] font-bold", props.class)}>
        {props.children}
      </label>
    </Show>
  )
}

// Flat grey when it cannot be tapped
function Box(props: { checked: boolean; small?: boolean; disabled?: boolean; class?: string }) {
  return (
    <span
      aria-hidden="true"
      class={cn(
        "grid shrink-0 place-items-center transition-colors",
        props.small ? "size-[18px] rounded-[6px]" : "size-7 rounded-[10px]",
        props.checked
          ? "bg-primary text-white"
          : props.disabled
            ? "bg-muted shadow-[inset_0_0_0_2px_#C9DCCF]"
            : cn("bg-white shadow-[inset_0_0_0_2px_#7DBB8D]", !props.small && "shadow-[inset_0_0_0_2px_#7DBB8D,0_3px_0_#A9D3B1]"),
        props.class
      )}
    >
      <Show when={props.checked}>
        <Check class={cn("motion-safe:animate-in motion-safe:zoom-in-50", props.small ? "size-3" : "size-[18px]")} stroke-width={props.small ? 4 : 3} />
      </Show>
    </span>
  )
}

// The small box in an example or a preview; nothing to tap.
export const SmallTick = (props: { checked: boolean }) => <Box checked={props.checked} small />

export function TickButton(props: { checked: boolean; label: string; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={props.checked ? "true" : "false"}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
      class={cn("-m-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg disabled:cursor-default", focusRing)}
    >
      <Box checked={props.checked} disabled={props.disabled} />
    </button>
  )
}

// White, raised minus and plus on a coloured card.
export function Stepper(props: { name: string; value: number; step: number; edge: string; onChange: (value: number) => void }) {
  const side = cn("relative grid h-[34px] w-[42px] cursor-pointer place-items-center after:absolute after:-inset-y-1.5 after:inset-x-0 disabled:opacity-40", focusRing)
  return (
    <span class="inline-flex shrink-0 items-center rounded-xl bg-white" style={{ "box-shadow": `0 3px 0 ${props.edge}` }}>
      <button
        type="button"
        aria-label={t("habits.less", { name: props.name })}
        disabled={props.value <= 0}
        onClick={() => props.onChange(Math.max(0, props.value - props.step))}
        class={cn(side, "rounded-l-xl")}
      >
        <Minus class="size-4" stroke-width={3} />
      </button>
      <span class="h-[18px] w-px bg-border" />
      <button
        type="button"
        aria-label={t("habits.more", { name: props.name })}
        onClick={() => props.onChange(props.value + props.step)}
        class={cn(side, "rounded-r-xl")}
      >
        <Plus class="size-4" stroke-width={3} />
      </button>
    </span>
  )
}

export function Chip(props: { color?: string; pressed?: boolean; onClick: () => void; children: JSX.Element }) {
  return (
    <button
      type="button"
      aria-pressed={props.pressed === undefined ? undefined : props.pressed ? "true" : "false"}
      onClick={() => props.onClick()}
      style={props.color ? { background: props.color } : undefined}
      class={cn(
        "relative shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-sm font-semibold whitespace-nowrap after:absolute after:inset-x-0 after:-inset-y-1.5",
        !props.color && (props.pressed ? "bg-secondary" : "bg-muted"),
        focusRing
      )}
    >
      {props.children}
    </button>
  )
}

const AVATARS = ["#D3F1D6", "#F8D8E1", "#CFD3F3", "#FFEDB3", "#FFD3BD", "#CDE9F8"]

export interface Person {
  id: string
  // As shown to this user: "You" for themselves
  label: string
  color: string
}

// The group's members, this user first.
export function peopleOf(group: HabitGroup | undefined, me: string | undefined): Person[] {
  const members: HabitMember[] = group?.members ?? []
  const mine = members.filter((m) => m.id === me)
  return [...mine, ...members.filter((m) => m.id !== me)].map((m, i) => ({
    id: m.id,
    label: m.id === me ? t("habits.you") : (m.name ?? t("habits.member")),
    color: AVATARS[i % AVATARS.length],
  }))
}

export function Avatar(props: { person: Pick<Person, "label" | "color">; size?: number }) {
  const size = () => props.size ?? 30
  return (
    <span
      aria-hidden="true"
      class="grid shrink-0 place-items-center rounded-full font-bold"
      style={{
        background: props.person.color,
        width: `${size()}px`,
        height: `${size()}px`,
        "font-size": `${Math.round(size() * 0.47)}px`,
      }}
    >
      {props.person.label.slice(0, 1).toUpperCase()}
    </span>
  )
}

// The others in a shared habit, on the daily list: a tick on whoever is done, nothing on the rest.
export function FriendsDone(props: { people: Person[]; done: string[] }) {
  const done = () => props.people.filter((p) => props.done.includes(p.id))
  const line = () => {
    const [first, second] = done()
    if (!first) return ""
    if (done().length === 1) return t("habits.friendDone", { name: first.label })
    return done().length === 2
      ? t("habits.friendsTwoDone", { name: first.label, other: second!.label })
      : t("habits.friendsManyDone", { count: done().length })
  }
  return (
    <div class="flex items-center gap-2 py-1">
      <span class="flex gap-1">
        <For each={props.people}>
          {(person) => (
            <span class="relative">
              <Avatar person={person} size={28} />
              <Show when={props.done.includes(person.id)}>
                <span class="absolute -right-1 -bottom-0.5 grid size-3.5 place-items-center rounded-full bg-primary text-white ring-2 ring-white">
                  <Check class="size-2.5" stroke-width={4} aria-hidden="true" />
                </span>
              </Show>
            </span>
          )}
        </For>
      </span>
      <span class="min-w-0 truncate text-sm">{line()}</span>
    </div>
  )
}

export function MemberBar(props: { person: Person; done: number; of: number; cheering?: boolean; action?: JSX.Element }) {
  return (
    <li class="flex h-[42px] items-center gap-2.5 text-[15px]">
      <Avatar person={props.person} />
      <span class="w-16 truncate font-semibold">{props.person.label}</span>
      {/* A full bar says nothing the count does not, so it makes room for the cheer button */}
      <span aria-hidden="true" class={cn("h-2.5 flex-1 overflow-hidden rounded-full bg-white", props.cheering && "invisible")}>
        <span
          class="block h-full rounded-full bg-primary transition-[width] duration-300"
          style={{ width: `${Math.min(100, (props.done / props.of) * 100)}%` }}
        />
      </span>
      <span class="min-w-8 text-right tabular-nums">
        {props.done}/{props.of}
      </span>
      {props.action}
    </li>
  )
}

// A full-height screen without the bottom navigation, with its main button kept at the bottom.
export function Screen(props: { children: JSX.Element; action: JSX.Element }) {
  return (
    <div class="mx-auto flex min-h-svh max-w-lg flex-col">
      <div class="flex-1 pb-6">{props.children}</div>
      <div class="sticky bottom-0 flex justify-end bg-gradient-to-t from-background from-70% to-transparent px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        {props.action}
      </div>
    </div>
  )
}

export function BackTitle(props: { title: string; onBack: () => void }) {
  return (
    <div class="flex items-center gap-1 px-3 pt-3">
      <BackButton onBack={props.onBack} />
      <h1 class="min-w-0 text-[22px] font-bold break-words">{props.title}</h1>
    </div>
  )
}

export function BackButton(props: { onBack: () => void; floating?: boolean }) {
  return (
    <button
      type="button"
      aria-label={t("common.back")}
      onClick={() => props.onBack()}
      class={cn("grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-secondary-foreground", focusRing, props.floating && "absolute top-2 left-3")}
    >
      <span class={cn("grid size-9 place-items-center rounded-full", props.floating && "bg-white shadow-[0_3px_0_var(--soft-edge)]")}>
        <ChevronLeft class="size-6" stroke-width={2.6} />
      </span>
    </button>
  )
}

export function DayChips(props: { days: number[]; onToggle: (day: number) => void; label: (day: number, width: "long" | "short") => string }) {
  return (
    <div class="grid grid-cols-7 gap-1">
      <For each={[0, 1, 2, 3, 4, 5, 6]}>
        {(day) => (
          <button
            type="button"
            aria-label={props.label(day, "long")}
            aria-pressed={props.days.includes(day) ? "true" : "false"}
            onClick={() => props.onToggle(day)}
            class={cn(
              "h-11 cursor-pointer rounded-xl text-sm font-semibold transition-colors",
              props.days.includes(day) ? "bg-primary text-white" : "bg-muted text-muted-foreground",
              focusRing
            )}
          >
            {props.label(day, "short")}
          </button>
        )}
      </For>
    </div>
  )
}
