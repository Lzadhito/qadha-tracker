import { createSignal, createUniqueId, For, onSettled, Show, Switch, Match, untrack } from "solid-js"
import { useNavigate, useSearchParams } from "@solidjs/router"
import { ChevronRight, Plus, X } from "@lucide/solid"
import { HabitArt } from "~/components/habits/art"
import { ChoreEditor } from "~/components/habits/chores"
import {
  Avatar,
  BackButton,
  BackTitle,
  Chip,
  DayChips,
  focusRing,
  inputClass,
  Label,
  MemberBar,
  peopleOf,
  Screen,
  SmallTick,
  TickButton,
  TINTS,
  type Person,
} from "~/components/habits/parts"
import { InviteSheet, TogetherSheet } from "~/components/habits/sheets"
import { CheckRow, CountCard, ItemTiles } from "~/components/habits/views"
import { Button } from "~/components/ui/button"
import { Arch } from "~/components/qadha/Arch"
import { QadhaRow } from "~/components/qadha/QadhaRow"
import { AppCards } from "~/components/habits/AppCards"
import { LINKS } from "~/lib/habit-links"
import { qadhaHabit } from "~/lib/qadha-habit"
import { startHabitSync } from "~/lib/habit-sync"
import {
  addHabit,
  amountOf,
  cleanDays,
  fullValue,
  HABIT_KINDS,
  itemBits,
  linkOf,
  MAX_ITEMS,
  MAX_NOTE,
  startingChores,
  updateHabit,
  useHabitStore,
  type AppLink,
  type Habit,
  type HabitKind,
  type HabitLink,
} from "~/lib/habits"
import { t } from "~/lib/i18n"
import { readStoredSession } from "~/lib/supabase"
import { cn } from "~/lib/utils"
import { MONDAY_FIRST, weekdayName } from "~/lib/weekdays"
import { wibDateKey } from "~/lib/wib"

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
const unitNames = () => t("habits.units").split("|")
const itemSets = () => t("habits.itemSets").split("|").map((set) => set.split(", "))

interface Preset {
  key: string
  color: string
  kind: HabitKind
  // Which of itemSets()
  items?: number
  days?: number[]
  link?: HabitLink
  reflect?: boolean
}

const [BLUE, YELLOW, PINK, PEACH, LAVENDER] = TINTS.map((tint) => tint.fill)

const PRESETS: Preset[] = [
  { key: "workout", color: LAVENDER, kind: "check", days: LINKS.workout.weekdays, link: "workout" },
  { key: "nafahat", color: YELLOW, kind: "check", link: "nafahat", reflect: true },
  { key: "qadha", color: PINK, kind: "check", link: "qadha" },
  { key: "prayer", color: PINK, kind: "check", items: 0 },
  { key: "book", color: YELLOW, kind: "check", reflect: true },
  { key: "duha", color: LAVENDER, kind: "check" },
  { key: "quran", color: BLUE, kind: "check", reflect: true },
  { key: "dhikr", color: PINK, kind: "check", items: 1 },
  { key: "charity", color: BLUE, kind: "check" },
  { key: "late", color: YELLOW, kind: "quit" },
  { key: "house", color: PEACH, kind: "tasks" },
]

// Kinds offered for a new habit. A count can no longer be started; old ones keep working.
const NEW_KINDS = HABIT_KINDS.filter((kind) => kind !== "count")

const habitOf = (preset: Preset) => ({
  name: t(`habits.presets.${preset.key}`),
  kind: preset.kind,
  items: preset.items === undefined ? undefined : itemSets()[preset.items],
  weekdays: preset.days ?? EVERY_DAY,
  link: preset.link,
})

// A suggestion as a ready habit, for the welcome screen. Not for chores, which need writing first.
export function suggestedHabit(key: string) {
  const preset = PRESETS.find((p) => p.key === key)!
  return { ...habitOf(preset), color: preset.color }
}

// A filled-in example of each kind, shown on its card.
function Sample(props: { kind: HabitKind }) {
  const s = (key: string) => t(`habits.sample.${key}`)
  const line = "flex h-[23px] items-center justify-between gap-1.5 whitespace-nowrap"
  return (
    <span class="block rounded-xl bg-white px-2.5 pt-2 pb-1.5 text-sm">
      <Switch>
        <Match when={props.kind === "check"}>
          <b class="block truncate">{s("dhikr")}</b>
          <span class={line}>
            {s("morning")} <SmallTick checked />
          </span>
          <span class={line}>
            {s("evening")} <SmallTick checked={false} />
          </span>
        </Match>
        <Match when={props.kind === "quit"}>
          <b class="block truncate">{s("late")}</b>
          <span class="flex h-[46px] items-center gap-1.5">
            <b class="text-[32px] tracking-tight">23</b> {s("daysUnit")}
          </span>
        </Match>
        <Match when={props.kind === "tasks"}>
          <b class="block truncate">{s("house")}</b>
          <span class="block h-[23px] truncate">
            <b>{weekdayName(2, "short")}</b>&nbsp; {s("bathroom")}
          </span>
          <span class="block h-[23px] truncate">
            <b>{weekdayName(3, "short")}</b>&nbsp; {s("yard")}
          </span>
        </Match>
      </Switch>
    </span>
  )
}

interface ItemRow {
  text: string
  // The saved item's bit, so its marks stay with it; missing for a new item
  bit?: number
}

const toRows = (texts: string[], bits: number[] = []): ItemRow[] => texts.map((text, i) => ({ text, bit: bits[i] }))

// Adds a habit, or edits `habit`. An edit starts at the details and keeps the way of tracking, since
// the days already marked only make sense that way.
export function HabitForm(props: { habit?: Habit }) {
  const start = untrack(() => props.habit)
  const navigate = useNavigate()
  const store = useHabitStore()
  const today = wibDateKey()
  const me = readStoredSession()?.user.id
  const nameId = createUniqueId()
  const targetId = createUniqueId()
  const sinceId = createUniqueId()
  const noteId = createUniqueId()
  onSettled(() => startHabitSync())

  const [name, setName] = createSignal(start?.name ?? "")
  const [kind, setKind] = createSignal<HabitKind | undefined>(start?.kind)
  const [target, setTarget] = createSignal(String(start?.target ?? 20))
  const [unit, setUnit] = createSignal(start ? (start.unit ?? "") : unitNames()[0])
  const [items, setItems] = createSignal<ItemRow[]>(start ? toRows(start.items ?? [], itemBits(start)) : [])
  const [link, setLink] = createSignal<HabitLink | undefined>(start && linkOf(start))
  const [reflect, setReflect] = createSignal(!!start?.reflect)
  const [days, setDays] = createSignal(start?.weekdays?.length ? start.weekdays : EVERY_DAY)
  const [chores, setChores] = createSignal<Record<number, string>>(start ? startingChores(start) : {})
  const [since, setSince] = createSignal(start?.since ?? today)
  const [groupId, setGroupId] = createSignal<string | undefined>(start?.groupId)
  // undefined: the usual way for the kind (chores once for all, the rest each their own)
  const [each, setEach] = createSignal<boolean | undefined>(start?.groupId ? !!start.each : undefined)
  const [who, setWho] = createSignal<Record<number, string>>(start?.who ?? {})
  const [note, setNote] = createSignal(start?.note ?? "")
  // What was tapped in the live preview
  const [tried, setTried] = createSignal(0)
  const [together, setTogether] = createSignal(false)
  const [inviting, setInviting] = createSignal(false)

  // The steps are in the address, so the phone's own back button works too.
  const [search, setSearch] = useSearchParams<{ step: string }>()
  const step = () => {
    if (start) return search.step === "3" ? "3" : "2"
    return kind() ? (search.step ?? "1") : "1"
  }
  const goTo = (next: string) => {
    setSearch({ step: next })
    window.scrollTo(0, 0)
  }

  const isEach = () => !!groupId() && kind() !== "quit" && (each() ?? kind() !== "tasks")
  // Its amounts are nobody else's business, so it is never shared.
  const isQadha = () => kind() === "check" && link() === "qadha"
  const writtenItems = () => items().filter((item) => item.text.trim())
  const draft = (): Habit => ({
    id: "draft",
    name: name().trim(),
    kind: kind() ?? "check",
    target: Math.max(1, Math.floor(Number(target())) || 1),
    unit: unit(),
    items: kind() === "check" ? writtenItems().map((item) => item.text) : undefined,
    link: kind() === "check" ? link() : undefined,
    reflect: reflect(),
    since: since() || today,
    weekdays: days(),
    chores: chores(),
    who: who(),
    groupId: groupId(),
    each: isEach(),
    note: note(),
  })
  const ready = () =>
    !!name().trim() &&
    (kind() === "tasks" ? Object.values(chores()).some((text) => text.trim()) : kind() === "quit" || days().length > 0)

  const save = () => {
    if (start) updateHabit(start.id, { ...draft(), bits: writtenItems().map((item) => item.bit ?? -1) })
    else addHabit(draft())
    // Straight on to logging, or to setting qadha up first
    navigate(!start && isQadha() ? "/log" : "/habits")
  }

  const applyPreset = (preset: Preset) => {
    setName(t(`habits.presets.${preset.key}`))
    setItems(preset.items === undefined ? [] : toRows(itemSets()[preset.items]))
    setDays(preset.days ?? EVERY_DAY)
    setLink(preset.link)
    setReflect(!!preset.reflect)
    setTried(0)
  }

  // What was filled in for one kind does not carry over to another.
  const chooseKind = (next: HabitKind) => {
    if (next !== kind()) {
      setKind(next)
      setName("")
      setItems([])
      setDays(EVERY_DAY)
      setLink(undefined)
      setChores({})
      setTried(0)
    }
    goTo("2")
  }

  const group = () => store().groups?.find((g) => g.id === groupId())
  const people = () => peopleOf(group(), me)

  const NameInput = () => (
    <input
      id={nameId}
      class={cn(inputClass, !start && "border-primary")}
      placeholder={t("habits.namePlaceholder")}
      maxlength="100"
      autocomplete="off"
      value={name()}
      onInput={(e) => setName(e.currentTarget.value)}
    />
  )

  // Step 1: the kind --------------------------------------------------------

  const ChooseKind = () => (
    <Screen action={null}>
      <BackTitle title={t("habits.add")} onBack={() => navigate("/habits")} />
      <div class="px-5">
        <Label class="mt-1 mb-3">{t("habits.howToTrack")}</Label>
        <div class="grid gap-3">
          <For each={NEW_KINDS}>
            {(k) => (
              <button
                type="button"
                aria-label={t(`habits.kind.${k}`)}
                onClick={() => chooseKind(k)}
                class={cn(
                  "grid cursor-pointer grid-cols-2 overflow-hidden rounded-[18px] bg-muted text-left transition-[box-shadow,scale] outline-none active:scale-[0.98]",
                  "focus-visible:shadow-[0_0_0_3px_var(--foreground)]",
                  kind() === k && "shadow-[0_0_0_3px_var(--primary)]"
                )}
              >
                <HabitArt scene={k} class="h-full min-h-[150px]" />
                <span class="block self-center p-2">
                  <b class="mb-1.5 block pl-1 text-[17px]">{t(`habits.kind.${k}`)}</b>
                  <Sample kind={k} />
                </span>
              </button>
            )}
          </For>
        </div>
        <Show when={!qadhaHabit()}>
          <button
            type="button"
            onClick={() => {
              chooseKind("check")
              applyPreset(PRESETS.find((preset) => preset.link === "qadha")!)
            }}
            class={cn(
              "mt-3 flex w-full cursor-pointer items-center gap-3 rounded-[18px] p-3 text-left transition-[scale] active:scale-[0.98]",
              focusRing
            )}
            style={{ background: PINK }}
          >
            <span class="grid size-12 shrink-0 place-items-center rounded-xl bg-white">
              <Arch class="size-6" />
            </span>
            <span class="min-w-0 flex-1">
              <b class="block text-[17px]">{t("habits.presets.qadha")}</b>
              <span class="block text-sm leading-snug">{t("qadhaHabit.cardText")}</span>
            </span>
            <Plus class="size-5 shrink-0" stroke-width={2.8} aria-hidden="true" />
          </button>
        </Show>
        <AppCards
          title={t("habits.apps.title")}
          class="mt-6"
          onPick={(link) => {
            chooseKind("check")
            applyPreset(PRESETS.find((preset) => preset.link === link)!)
          }}
        />
      </div>
    </Screen>
  )

  // Step 2: what this kind needs --------------------------------------------

  const Preview = () => (
    <>
      <Label class="mt-3.5 mb-2">{t("habits.looksLike")}</Label>
      <Switch>
        <Match when={kind() === "count"}>
          <CountCard habit={draft()} value={tried()} onChange={setTried} tint={TINTS[0]} wide class="rounded-[20px]" />
        </Match>
        <Match when={kind() === "quit"}>
          <div class="rounded-[20px] bg-[#FFEDB3] px-4 pt-3 pb-3.5">
            <p class="font-bold break-words">{name()}</p>
            <p>
              <b class="text-[44px] leading-tight tracking-tight">{cleanDays(draft(), today)}</b> {t("habits.inARow")}
            </p>
          </div>
        </Match>
        <Match when={draft().items?.length}>
          <ItemTiles habit={draft()} value={tried()} onChange={setTried} />
        </Match>
        <Match when={kind() === "check"}>
          <div class="rounded-[20px] bg-[#F8D8E1] px-4 py-2">
            <Show when={isQadha()} fallback={<CheckRow habit={draft()} value={tried()} onChange={setTried} />}>
              <QadhaRow habit={draft()} value={0} />
            </Show>
          </div>
        </Match>
      </Switch>
    </>
  )

  const CountFields = () => (
    <>
      <Label for={targetId} class="mt-6 mb-2">
        {t("habits.target")}
      </Label>
      <div class="grid grid-cols-[96px_1fr] gap-2">
        <input
          id={targetId}
          class={inputClass}
          type="number"
          min="1"
          max="100000"
          inputmode="numeric"
          value={target()}
          onInput={(e) => setTarget(e.currentTarget.value)}
        />
        <input
          aria-label={t("habits.unit")}
          class={inputClass}
          maxlength="20"
          value={unit()}
          onInput={(e) => setUnit(e.currentTarget.value)}
        />
      </div>
      <div class="mt-2.5 flex flex-wrap gap-1.5">
        <For each={unitNames()}>
          {(option) => (
            <Chip pressed={unit() === option} onClick={() => setUnit(option)}>
              {option}
            </Chip>
          )}
        </For>
      </div>
    </>
  )

  const ItemFields = () => (
    <>
      <Label class="mt-6 mb-2">{t("habits.items")}</Label>
      <ul class="space-y-2">
        <For each={items().map((_, i) => i)}>
          {(i) => (
            <li class="flex gap-1">
              <input
                aria-label={t("habits.itemN", { n: i + 1 })}
                placeholder={t("habits.itemN", { n: i + 1 })}
                class={inputClass}
                maxlength="30"
                value={items()[i]?.text ?? ""}
                onInput={(e) => {
                  const text = e.currentTarget.value
                  setItems((all) => all.map((item, at) => (at === i ? { ...item, text } : item)))
                }}
              />
              <button
                type="button"
                aria-label={t("habits.removeItem", { name: items()[i]?.text || t("habits.itemN", { n: i + 1 }) })}
                onClick={() => {
                  setItems((all) => all.filter((_, at) => at !== i))
                  setTried(0)
                }}
                class={cn("grid h-[46px] w-11 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground", focusRing)}
              >
                <X class="size-5" />
              </button>
            </li>
          )}
        </For>
      </ul>
      <div class={cn("flex flex-wrap gap-1.5", items().length > 0 && "mt-2.5")}>
        <Show when={items().length < MAX_ITEMS}>
          <Chip pressed onClick={() => setItems((all) => [...all, { text: "" }])}>
            + {t("habits.addItem")}
          </Chip>
        </Show>
        <Show when={items().length === 0}>
          <For each={itemSets()}>{(set) => <Chip onClick={() => setItems(toRows(set))}>{set.length > 2 ? `${set[0]} – ${set.at(-1)}` : set.join(", ")}</Chip>}</For>
        </Show>
      </div>
    </>
  )

  const LinkFields = (props: { link: AppLink }) => (
    <>
      <Label class="mt-6 mb-1">{t("habits.linked", { app: LINKS[props.link].app })}</Label>
      <p class="mb-2.5 text-[15px] text-muted-foreground">
        {t(`habits.linkHint.${props.link}`)} {t("habits.sameAccount")}
      </p>
      <Chip onClick={() => setLink(undefined)}>{t("habits.unlink")}</Chip>
    </>
  )

  const Details = () => (
    <Screen
      action={
        <Button disabled={!ready()} onClick={save}>
          {kind() === "tasks" && !start ? t("habits.saveSchedule") : t("habits.save")}
        </Button>
      }
    >
      <div class="relative">
        <HabitArt scene={kind()!} class="h-[196px]" />
        <BackButton floating onBack={() => (start ? navigate("/habits") : goTo("1"))} />
      </div>
      <div class="px-5 pt-4">
        <h1 class="text-[22px] font-bold">{start ? t("habits.edit") : t(`habits.kind.${kind()!}`)}</h1>
        <Label for={nameId} class="mt-3 mb-2">
          {t("habits.name")}
        </Label>
        <NameInput />
        <Show when={!start}>
          <div class="flex flex-wrap gap-1.5 pt-3">
            <For each={PRESETS.filter((preset) => preset.kind === kind() && !(preset.link === "qadha" && qadhaHabit()))}>
              {(preset) => (
                <Chip color={preset.color} onClick={() => applyPreset(preset)}>
                  {t(`habits.presets.${preset.key}`)}
                </Chip>
              )}
            </For>
          </div>
        </Show>
        <Show
          when={kind() !== "tasks"}
          fallback={
            <>
              <p class="mt-1 mb-2 text-[15px] text-muted-foreground">{t("habits.scheduleHint")}</p>
              <ChoreEditor chores={chores()} onChange={setChores} />
            </>
          }
        >
          <Show when={name().trim()}>
            <Preview />
          </Show>
          <Show when={kind() === "count"}>
            <CountFields />
          </Show>
          <Show when={kind() === "check"}>
            <Show when={link()} fallback={<ItemFields />}>
              {(link) => (
                <Show
                  when={link() !== "qadha"}
                  fallback={<p class="mt-4 text-[15px] text-muted-foreground">{t("qadhaHabit.hint")}</p>}
                >
                  <LinkFields link={link() as AppLink} />
                </Show>
              )}
            </Show>
          </Show>
          <Show
            when={kind() !== "quit"}
            fallback={
              <>
                <Label for={sinceId} class="mt-6 mb-2">
                  {t("habits.since")}
                </Label>
                <input
                  id={sinceId}
                  type="date"
                  class={inputClass}
                  max={today}
                  value={since()}
                  onInput={(e) => setSince(e.currentTarget.value)}
                />
              </>
            }
          >
            <Label class="mt-6 mb-2">{t("habits.days")}</Label>
            <DayChips
              days={days()}
              label={weekdayName}
              onToggle={(day) => setDays((all) => (all.includes(day) ? all.filter((d) => d !== day) : [...all, day]))}
            />
            <Show when={!isQadha()}>
              <div class="mt-6 flex items-center justify-between gap-3">
                <div>
                  <Label>{t("habits.reflectAsk")}</Label>
                  <p class="mt-0.5 text-sm text-muted-foreground">{t("habits.reflectAskHint")}</p>
                </div>
                <TickButton checked={reflect()} label={t("habits.reflectAsk")} onChange={setReflect} />
              </div>
            </Show>
          </Show>
        </Show>
        <Label for={noteId} class="mt-6 mb-1">
          {t("habits.note")}
        </Label>
        <p id={`${noteId}-hint`} class="mb-2 text-[15px] text-muted-foreground">
          {t("habits.noteHint")}
        </p>
        <textarea
          id={noteId}
          aria-describedby={`${noteId}-hint`}
          class={cn(inputClass, "block h-auto resize-none py-2.5")}
          rows="4"
          maxlength={MAX_NOTE}
          placeholder={t("habits.notePlaceholder")}
          value={note()}
          onInput={(e) => setNote(e.currentTarget.value)}
        />
        <Show when={!isQadha()}>
          <button
            type="button"
            disabled={!ready()}
            onClick={() => goTo("3")}
            class={cn("mt-4 -mx-1 flex min-h-12 w-[calc(100%+0.5rem)] cursor-pointer items-center justify-between rounded-lg px-1 disabled:opacity-50", focusRing)}
          >
            <span class="text-[15px] font-bold">{t("habits.withWhom")}</span>
            <span class="flex items-center gap-1 font-semibold text-secondary-foreground">
              {group()?.name ?? t("habits.alone")}
              <ChevronRight class="size-5" />
            </span>
          </button>
        </Show>
      </div>
    </Screen>
  )

  // Step 3: alone or with a group -------------------------------------------

  const HowCard = (props: { each: boolean }) => (
    <button
      type="button"
      aria-label={props.each ? t("habits.each") : t("habits.once")}
      aria-pressed={isEach() === props.each ? "true" : "false"}
      onClick={() => setEach(props.each)}
      class={cn(
        "flex cursor-pointer flex-col rounded-[18px] bg-muted px-2 pt-3 pb-2 text-left outline-none focus-visible:shadow-[0_0_0_3px_var(--foreground)]",
        isEach() === props.each && "shadow-[0_0_0_3px_var(--primary)]"
      )}
    >
      <b class="pl-1">{props.each ? t("habits.each") : t("habits.once")}</b>
      <span class="mt-2 block w-full flex-1 rounded-xl bg-white px-2.5 py-2 text-sm">
        <b class="block truncate">{name()}</b>
        <For each={people().slice(0, props.each ? 3 : 1)}>
          {(person, i) => (
            <span class="flex h-8 items-center gap-1.5">
              <Avatar person={person} size={24} />
              <span class="min-w-0 flex-1 truncate">{person.label}</span>
              <SmallTick checked={i() < 2} />
            </span>
          )}
        </For>
        <Show when={!props.each}>
          <span class="mt-2 inline-block rounded-[9px] bg-secondary px-2 py-1 font-semibold text-secondary-foreground">
            {t("habits.doneToday")}
          </span>
        </Show>
      </span>
    </button>
  )

  // Each tap hands the chore to the next member, then to nobody in particular.
  const nextPerson = (day: number) => {
    const ids = [...people().map((p) => p.id), undefined]
    const next = ids[(ids.indexOf(who()[day]) + 1) % ids.length]
    setWho((all) => {
      const { [day]: _, ...rest } = all
      return next ? { ...rest, [day]: next } : rest
    })
  }

  const names = () => {
    const others = people().filter((p) => p.id !== me).map((p) => p.label)
    return others.length > 1 ? `${others.slice(0, -1).join(", ")} ${t("habits.and")} ${others.at(-1)}` : others[0]
  }
  // This user the way the others see them
  const seen = (): Person | undefined => {
    const mine = people().find((p) => p.id === me)
    return mine && { ...mine, label: group()?.members?.find((m) => m.id === me)?.name ?? t("habits.member") }
  }
  const whole = () => amountOf(draft(), fullValue(draft()))

  const WithWhom = () => (
    <Screen
      action={
        <Button disabled={!ready()} onClick={save}>
          {t("habits.save")}
        </Button>
      }
    >
      <BackTitle title={name()} onBack={() => goTo("2")} />
      <div class="px-5">
        <Label class="mt-2 mb-2">{t("habits.withWhom")}</Label>
        <div class="flex flex-wrap gap-x-2 gap-y-3">
          <Button
            variant={groupId() ? "secondary" : "default"}
            class={groupId() ? "bg-muted [--edge:var(--border)]" : undefined}
            aria-pressed={groupId() ? "false" : "true"}
            onClick={() => setGroupId(undefined)}
          >
            {t("habits.alone")}
          </Button>
          <For each={store().groups ?? []}>
            {(g) => (
              <Button
                variant={groupId() === g.id ? "default" : "secondary"}
                class={groupId() === g.id ? undefined : "bg-muted [--edge:var(--border)]"}
                aria-pressed={groupId() === g.id ? "true" : "false"}
                onClick={() => {
                  setGroupId(g.id)
                  setWho({})
                }}
              >
                {g.name}
              </Button>
            )}
          </For>
          <Button variant="secondary" onClick={() => (groupId() ? setInviting(true) : setTogether(true))}>
            <Plus stroke-width={2.8} />
            {t("habits.invite")}
          </Button>
        </div>
        <Show when={groupId()}>
          <div class="mt-4 flex items-center gap-2">
            <For each={people().slice(0, 5)}>{(person) => <Avatar person={person} size={38} />}</For>
            <span class="ml-1 min-w-0 text-sm text-muted-foreground">
              {people().length > 1 ? people().map((p) => p.label).join(", ") : t("habits.justYou")}
            </span>
          </div>
          <Show when={kind() !== "quit"}>
            <Label class="mt-6 mb-3">{t("habits.howDone")}</Label>
            <div class="grid grid-cols-2 gap-3">
              <HowCard each />
              <HowCard each={false} />
            </div>
          </Show>
          <Show when={kind() === "tasks" && !isEach()}>
            <Label class="mt-6">{t("habits.whoDoes")}</Label>
            <ul>
              <For each={MONDAY_FIRST.filter((day) => chores()[day]?.trim())}>
                {(day) => {
                  const person = () => people().find((p) => p.id === who()[day])
                  return (
                    <li class="flex h-[52px] items-center gap-2.5 border-b last:border-b-0">
                      <b class="w-9">{weekdayName(day, "short")}</b>
                      <span class="min-w-0 flex-1 truncate">{chores()[day]}</span>
                      <button
                        type="button"
                        aria-label={t("habits.assign", { chore: chores()[day], name: person()?.label ?? t("habits.nobody") })}
                        onClick={() => nextPerson(day)}
                        class={cn("flex h-11 cursor-pointer items-center gap-2 rounded-lg px-1 text-sm", focusRing)}
                      >
                        <span class={person() ? undefined : "text-muted-foreground"}>{person()?.label ?? t("habits.nobody")}</span>
                        <Avatar person={person() ?? { label: "?", color: "#EDF6EF" }} />
                      </button>
                    </li>
                  )
                }}
              </For>
            </ul>
          </Show>
          <Show when={isEach() && names() ? seen() : undefined}>
            {(person) => (
              <>
                <Label class="mt-6 mb-2">{t("habits.othersSee", { names: names() })}</Label>
                <div class="rounded-[18px] bg-[#CDE9F8] px-3.5 py-2">
                  <b>{name()}</b>
                  <ul>
                    <MemberBar person={person()} done={whole().done} of={whole().of} />
                  </ul>
                </div>
              </>
            )}
          </Show>
        </Show>
      </div>
      <TogetherSheet open={together()} onOpenChange={setTogether} onDone={setGroupId} />
      <InviteSheet group={inviting() ? group() : undefined} onClose={() => setInviting(false)} />
    </Screen>
  )

  return (
    <Switch fallback={<ChooseKind />}>
      <Match when={step() === "2"}>
        <Details />
      </Match>
      <Match when={step() === "3"}>
        <WithWhom />
      </Match>
    </Switch>
  )
}
