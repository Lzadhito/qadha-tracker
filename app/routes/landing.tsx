import type { JSX } from "@solidjs/web"
import { createSignal, For } from "solid-js"
import { AppCards } from "~/components/habits/AppCards"
import { HabitArt, Sunrise } from "~/components/habits/art"
import { focusRing, MemberBar, TickButton } from "~/components/habits/parts"
import { HabitName, ItemTiles } from "~/components/habits/views"
import { PrayerIcon, SKY } from "~/components/prayer/sky"
import { buttonVariants } from "~/components/ui/button"
import { isDone, type Habit, type HabitKind } from "~/lib/habits"
import i18n, { locale, t } from "~/lib/i18n"
import { PRAYERS } from "~/lib/queries/use-remaining"
import { useThemeColor } from "~/lib/theme-color"
import { cn } from "~/lib/utils"

// What someone who is not signed in sees at the site's address. The page runs through a day, from
// a morning sky at the top to the night above the footer.

const DAY_SKY = "#CDE9F8"
const wrap = "mx-auto w-full max-w-6xl px-5 md:px-8"
const h2 = "text-[32px] leading-[1.08] font-bold tracking-tight text-balance md:text-[42px]"
const text = "max-w-[52ch] text-[17px] leading-relaxed text-pretty"

const StartButton = (props: { class?: string }) => (
  <a href="/auth/sign-in" class={cn(buttonVariants(), "h-12 rounded-xl px-6 text-[17px]", props.class)}>
    {t("landing.start")}
  </a>
)

function LanguageSwitch() {
  return (
    <div role="group" aria-label={t("landing.language")} class="flex rounded-lg bg-white/70 p-0.5">
      <For each={["id", "en"] as const}>
        {(lang) => (
          <button
            type="button"
            lang={lang}
            aria-label={lang === "id" ? "Bahasa Indonesia" : "English"}
            aria-pressed={locale() === lang ? "true" : "false"}
            onClick={() => void i18n.changeLanguage(lang)}
            class={cn(
              "relative h-8 w-10 cursor-pointer rounded-md text-sm font-semibold after:absolute after:inset-x-0 after:-inset-y-1.5",
              locale() === lang && "bg-primary text-white",
              focusRing
            )}
          >
            {lang.toUpperCase()}
          </button>
        )}
      </For>
    </div>
  )
}

const rowCard = "rounded-[14px] bg-muted px-3.5 py-1.5"
const tickRow = "flex items-center justify-between gap-3"

// The Habit page in a phone, made of the app's own parts, so visitors can use it. Nothing is saved.
function Demo() {
  const habits = (): Habit[] => [
    { id: "prayers", name: t("landing.prayers"), kind: "check", items: PRAYERS.map((p) => t(`prayers.${p}`)) },
    { id: "quran", name: t("habits.presets.quran"), kind: "check" },
    { id: "duha", name: t("habits.presets.duha"), kind: "check" },
    { id: "house", name: t("habits.sample.house"), kind: "tasks" },
  ]
  // Fajr and Dhuhr are done, and the two after them
  const [values, setValues] = createSignal([0b11, 1, 1, 0])
  const set = (index: number) => (value: number) => setValues((old) => old.map((v, i) => (i === index ? value : v)))
  const Tick = (props: { index: number; label: string }) => (
    <TickButton checked={values()[props.index] > 0} label={props.label} onChange={(on) => set(props.index)(on ? 1 : 0)} />
  )
  const done = () => habits().filter((habit, i) => isDone(habit, values()[i])).length

  return (
    <div class="relative mx-auto w-full max-w-[360px] overflow-hidden rounded-[40px] border-[9px] border-[#0F2E20] bg-white">
      <div class="relative h-[150px] overflow-hidden">
        <Sunrise />
        <p class="relative px-4 pt-4 text-sm font-semibold">
          <span class="block text-base">{t("habits.title")}</span>
          <span class="text-[46px] leading-none font-bold tracking-tight">{done()}</span>
          <span class="text-2xl font-bold">/{habits().length}</span> {t("habits.todayDone")}
        </p>
      </div>
      <div class="space-y-3.5 px-2.5 pt-4 pb-6">
        <ItemTiles habit={habits()[0]} value={values()[0]} onChange={set(0)} />
        <div class="space-y-1.5">
          <For each={[1, 2]}>
            {(index) => (
              <div class={cn(rowCard, tickRow, "min-h-[60px]")}>
                <HabitName name={habits()[index].name} />
                <Tick index={index} label={habits()[index].name} />
              </div>
            )}
          </For>
        </div>
        <div class={rowCard}>
          <HabitName name={habits()[3].name} class="pt-1" />
          <div class={cn(tickRow, "h-[46px]")}>
            {t("habits.sample.bathroom")}
            <Tick index={3} label={t("habits.sample.bathroom")} />
          </div>
        </div>
      </div>
    </div>
  )
}

function Hero() {
  // Back to front: the sun, the hills, then everything else.
  return (
    <div class="relative isolate overflow-hidden" style={{ background: DAY_SKY }}>
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
        class="absolute inset-x-0 bottom-0 z-1 h-[260px] w-full md:h-[300px]"
      >
        <path d="M0 120Q360 10 760 90T1440 40V320H0Z" fill="#8FD3A0" />
        <path d="M0 216Q420 120 860 200T1440 150V320H0Z" fill="#237A54" />
      </svg>
      <header class={cn(wrap, "relative z-2 flex h-16 items-center gap-3 md:h-20")}>
        <img src="/logo.svg" alt="" class="size-9 rounded-[10px]" />
        <span class="flex-1 text-xl font-bold tracking-tight">Istiqamah</span>
        <LanguageSwitch />
        <a
          href="/auth/sign-in"
          class={cn("hidden min-h-11 items-center rounded-lg px-2 font-semibold sm:inline-flex", focusRing)}
        >
          {t("landing.signIn")}
        </a>
      </header>
      <div
        class={cn(
          wrap,
          "grid items-center gap-10 pt-6 pb-12 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:pt-4 md:pb-16"
        )}
      >
        <div class="relative z-2 md:pb-44">
          <h1 class="text-[44px] leading-[1.02] font-bold tracking-tight text-balance md:text-[56px] lg:text-[68px]">
            {t("auth.subtitle")}
          </h1>
          <p class="mt-4 max-w-[44ch] text-lg leading-relaxed text-pretty">{t("landing.lead")}</p>
          <StartButton class="mt-6" />
          <p class="mt-4 max-w-[40ch] text-[15px]">{t("landing.startNote")}</p>
        </div>
        <div class="relative">
          <svg
            aria-hidden="true"
            viewBox="0 0 600 600"
            class="absolute top-1/2 z-0 left-1/2 w-[680px] max-w-none -translate-x-1/2 -translate-y-[56%]"
          >
            <circle cx="300" cy="300" r="300" fill="#DFF1E2" />
            <circle cx="300" cy="300" r="244" fill="#F6F3C4" />
            <circle cx="300" cy="300" r="188" fill="#FFD98C" />
          </svg>
          <div class="relative z-2">
            <Demo />
            <p class="mx-auto mt-4 w-fit rounded-lg bg-[#0F4D2D] px-3 py-1.5 text-center text-[15px] font-semibold text-white">
              {t("landing.try")}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

// The kinds offered for a new habit
const KINDS: HabitKind[] = ["check", "quit", "tasks"]

function Kinds() {
  return (
    <section class={cn(wrap, "py-16 md:py-24")}>
      <h2 class={h2}>{t("landing.kindsTitle")}</h2>
      <ul class="mt-8 grid gap-6 sm:grid-cols-3">
        <For each={KINDS}>
          {(kind) => (
            <li class="grid grid-cols-2 items-center gap-4 sm:block">
              <HabitArt scene={kind} class="aspect-[8/6] rounded-[20px] sm:aspect-[8/5]" />
              <div class="min-w-0 sm:mt-3">
                <h3 class="text-xl font-bold">{t(`habits.kind.${kind}`)}</h3>
                <p class="mt-1 leading-snug text-pretty">{t(`landing.kinds.${kind}`)}</p>
              </div>
            </li>
          )}
        </For>
      </ul>
    </section>
  )
}

// A month that gets greener, in the colours of the app's calendar.
const GREENS = ["#E4EEE6", "#C3E8CA", "#8FD3A0", "#5DBD7D", "#237A54"]
const MONTH = [1, 0, 2, 1, 3, 2, 1, 2, 3, 1, 3, 4, 2, 3, 3, 4, 2, 4, 4, 3, 4, 4, 3, 4, 4, 4, 4, 4, 4, 4]

function Calendar() {
  return (
    <section class="bg-muted">
      <div class={cn(wrap, "grid items-center gap-10 py-16 md:grid-cols-2 md:gap-16 md:py-24")}>
        <div class="space-y-4">
          <h2 class={h2}>{t("landing.calendarTitle")}</h2>
          <p class={text}>{t("landing.calendarText")}</p>
          <p class={text}>{t("landing.noteText")}</p>
        </div>
        <ol aria-hidden="true" class="grid grid-cols-7 gap-1.5 rounded-[24px] bg-white p-4 md:order-first md:p-6">
          <For each={MONTH}>
            {(level, index) => (
              <li
                class={cn("grid aspect-square place-items-center rounded-xl font-semibold", level === 4 && "text-white")}
                style={{ background: GREENS[level] }}
              >
                {index() + 1}
              </li>
            )}
          </For>
        </ol>
      </div>
    </section>
  )
}

function Together() {
  const people = () => [
    { person: { id: "you", label: t("habits.you"), color: "#D3F1D6" }, done: 4 },
    { person: { id: "mother", label: t("landing.mother"), color: "#F8D8E1" }, done: 5 },
    { person: { id: "father", label: t("landing.father"), color: "#CFD3F3" }, done: 3 },
  ]
  return (
    <section style={{ background: SKY.asar.band }}>
      <div class={cn(wrap, "grid items-center gap-10 py-16 md:grid-cols-2 md:gap-16 md:py-24")}>
        <div class="space-y-4">
          <h2 class={h2}>{t("landing.togetherTitle")}</h2>
          <p class={text}>{t("landing.togetherText")}</p>
          <div class="max-w-md pt-3">
            <h3 class="font-bold">{t("landing.prayers")}</h3>
            <ul>
              <For each={people()}>{(row) => <MemberBar person={row.person} done={row.done} of={5} />}</For>
            </ul>
          </div>
        </div>
        <HabitArt scene="group" class="aspect-[8/5] rounded-[24px]" />
      </div>
    </section>
  )
}

const OWED = { subuh: 214, zuhur: 96, asar: 121, maghrib: 40, isya: 158 }

function Qadha() {
  return (
    <section style={{ background: SKY.maghrib.band }}>
      <div class={cn(wrap, "grid items-center gap-10 py-16 md:grid-cols-2 md:gap-16 md:py-24")}>
        <div class="space-y-4">
          <h2 class={h2}>{t("landing.qadhaTitle")}</h2>
          <p class={text}>{t("landing.qadhaText")}</p>
        </div>
        <ul class="overflow-hidden rounded-[24px] md:order-first">
          <For each={PRAYERS}>
            {(prayer) => (
              <li class="relative flex h-[74px] items-center gap-4 px-5" style={{ background: SKY[prayer].band }}>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 390 80"
                  preserveAspectRatio="xMaxYMax slice"
                  class="absolute inset-0 size-full"
                  fill="none"
                >
                  {SKY[prayer].scenery()}
                </svg>
                <PrayerIcon prayer={prayer} label="" class="relative size-11" />
                <span class="relative leading-tight">
                  <b class="block text-lg">{t(`prayers.${prayer}`)}</b>
                  {t("log.left", { duration: t("duration.day", { count: OWED[prayer] }) })}
                </span>
              </li>
            )}
          </For>
        </ul>
      </div>
    </section>
  )
}

function AppsAndPrivacy() {
  return (
    <div class={cn(wrap, "grid gap-14 py-16 md:grid-cols-2 md:gap-16 md:py-24")}>
      <AppCards title={t("habits.apps.title")} class="[&_h2]:text-[28px] [&_h2]:leading-tight [&_h2]:tracking-tight" />
      <section class="space-y-3">
        <h2 class="text-[28px] leading-tight font-bold tracking-tight">{t("landing.privacyTitle")}</h2>
        <p class={text}>{t("landing.privacyText")}</p>
        <p class={text}>{t("landing.privacyLocal")}</p>
      </section>
    </div>
  )
}

const STARS = [
  [90, 60, 3],
  [230, 130, 2.4],
  [360, 40, 2.6],
  [520, 110, 2],
  [900, 50, 2.6],
  [1040, 140, 2],
  [1360, 90, 3],
]

function Night(props: { children: JSX.Element }) {
  return (
    <section class="relative overflow-hidden pt-20 pb-52 text-center md:pt-24 md:pb-60" style={{ background: SKY.isya.band }}>
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 480"
        preserveAspectRatio="xMidYMax slice"
        class="absolute inset-0 size-full"
      >
        <g fill="#fff">
          <For each={STARS}>{([cx, cy, r]) => <circle cx={cx} cy={cy} r={r} />}</For>
        </g>
        <path d="M0 330Q360 260 760 318T1440 290V480H0Z" fill="#8FD3A0" />
        <path d="M0 400Q420 340 860 392T1440 360V480H0Z" fill="#0F4D2D" />
      </svg>
      <svg aria-hidden="true" viewBox="0 0 48 50" class="relative mx-auto mb-5 size-20">
        {SKY.isya.shape(SKY.isya.face)}
      </svg>
      <div class={cn(wrap, "relative")}>{props.children}</div>
    </section>
  )
}

const footerLink = "inline-flex min-h-11 items-center rounded-lg font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-white"

function Footer() {
  return (
    <footer class="relative -mt-px bg-[#0F4D2D] text-white">
      <div class={cn(wrap, "space-y-6 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))]")}>
        <nav aria-label="Lzadhito" class="flex flex-wrap gap-x-6">
          <a href="/auth/sign-in" class={footerLink}>
            {t("landing.signIn")}
          </a>
          <a href="https://sidequest.lzadhito.com/" class={footerLink}>
            Side Quest
          </a>
          <a href="https://nafahat.lzadhito.com/" class={footerLink}>
            Nafahat
          </a>
        </nav>
        <div class="flex flex-col gap-4 border-t border-white/25 pt-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p class="text-2xl font-bold tracking-tight">
              Lzadhito<span class="align-super text-sm font-semibold">™</span>
            </p>
            <p class="mt-1 text-[#D3F1D6]">
              © {new Date().getFullYear()} Lzadhito. {t("landing.madeBy")}
            </p>
          </div>
          <p class="text-sm text-[#D3F1D6] md:text-right">{t("about.disclaimer")}</p>
        </div>
      </div>
    </footer>
  )
}

export default function Landing() {
  useThemeColor(DAY_SKY)
  return (
    <>
      <main>
        <Hero />
        <Kinds />
        <Calendar />
        <Together />
        <Qadha />
        <AppsAndPrivacy />
        <Night>
          <h2 class={h2}>{t("welcome.title")}</h2>
          <StartButton class="mt-6" />
        </Night>
      </main>
      <Footer />
    </>
  )
}
