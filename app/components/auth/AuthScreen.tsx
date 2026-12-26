import { onSettled, Show } from "solid-js"
import type { JSX } from "@solidjs/web"
import { SKY } from "~/components/prayer/sky"
import { anchorForClock } from "~/lib/anchor"
import { t } from "~/lib/i18n"

const RAYS = [-60, -30, 0, 30, 60]

// The logo at full width: the sun (or moon) of the current prayer time over the hills, and a straight
// path that runs down into the white page holding `children`.
export function AuthScreen(props: { children: JSX.Element }) {
  const prayer = anchorForClock(new Date())
  const sky = SKY[prayer]

  // The phone's status bar continues the sky instead of the app's green.
  onSettled(() => {
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]'
    )
    if (!meta) return
    const previous = meta.content
    meta.content = sky.band
    return () => {
      meta.content = previous
    }
  })

  return (
    <main>
      <header
        class="relative h-[348px] overflow-hidden text-center"
        style={{ background: sky.band }}
      >
        <div class="relative px-5 pt-12">
          <h1 class="text-[46px] leading-none font-bold tracking-tight">
            {t("auth.title")}
          </h1>
          <p class="mt-2.5">{t("auth.subtitle")}</p>
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 390 80"
          preserveAspectRatio="xMidYMax slice"
          class="absolute inset-x-0 bottom-[84px] h-28 w-full"
          fill="none"
        >
          {sky.scenery()}
        </svg>
        <svg
          aria-hidden="true"
          viewBox="0 0 390 210"
          class="absolute bottom-0 left-1/2 h-[210px] w-[390px] -translate-x-1/2 overflow-visible"
        >
          <g class="duration-1000 ease-out motion-safe:animate-in motion-safe:slide-in-from-bottom-16">
            <Show
              when={prayer !== "isya"}
              fallback={
                <g transform="translate(143 6) scale(2.1)">
                  {sky.shape(sky.face)}
                </g>
              }
            >
              <g stroke={sky.edge} stroke-width="9" stroke-linecap="round">
                {RAYS.map((angle) => (
                  <path d="M195 45V33" transform={`rotate(${angle} 195 112)`} />
                ))}
              </g>
              <circle cx="195" cy="112" r="50" fill={sky.face} />
            </Show>
          </g>
          {/* Drawn far past both sides so the hill also fills a wide window. */}
          <path
            d="M-1800 126Q-50 126 0 120Q195 96 390 120Q440 126 2190 126V211H-1800Z"
            fill="#8FD3A0"
          />
          <path d="M187 107.5H203L300 211H90Z" fill="#FFFFFF" />
        </svg>
      </header>
      <div class="mx-auto max-w-sm px-5 pt-5 pb-8">{props.children}</div>
    </main>
  )
}
