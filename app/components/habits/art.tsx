import type { JSX } from "@solidjs/web"
import { Show } from "solid-js"
import { SKY } from "~/components/prayer/sky"
import type { HabitKind } from "~/lib/habits"
import type { Prayer } from "~/lib/queries/use-remaining"
import { cn } from "~/lib/utils"

// The illustrations of the habit screens, from the "Tambah habit" and "Halaman Habit" designs.

const LIGHT_HILL = "#8FD3A0"
const DARK_HILL = "#237A54"

function Cloud(props: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${props.x} ${props.y}) scale(${props.scale})`} fill="#fff">
      <rect y="12" width="62" height="18" rx="9" />
      <circle cx="22" cy="13" r="12" />
      <circle cx="39" cy="15" r="9" />
    </g>
  )
}

function Hills() {
  return (
    <>
      <path d="M0 150Q80 122 170 142T320 132V200H0Z" fill={LIGHT_HILL} />
      <path d="M0 172Q90 152 190 168T320 160V200H0Z" fill={DARK_HILL} />
    </>
  )
}

function Tick(props: { x: number; y: number; color: string }) {
  return (
    <path
      d={`M${props.x - 6} ${props.y + 0.5}l4.3 4.3 7.7 -8.6`}
      stroke={props.color}
      stroke-width="3"
      stroke-linecap="round"
      stroke-linejoin="round"
      fill="none"
    />
  )
}

// A prayer time's sun or moon: ticked when done, a plain white shape while not.
function SunShape(props: { prayer: Prayer; done: boolean }) {
  const sky = () => SKY[props.prayer]
  return (
    <Show when={props.done} fallback={<g opacity="0.95">{sky().shape("#FFFFFF")}</g>}>
      <Show when={props.prayer === "subuh" || props.prayer === "maghrib"}>{sky().around()}</Show>
      <g transform={`translate(0 ${sky().depth})`}>{sky().shape(sky().edge)}</g>
      {sky().shape(sky().face)}
      <Tick
        x={props.prayer === "isya" ? 17 : sky().center[0]}
        y={props.prayer === "isya" ? 27 : sky().center[1]}
        color={props.prayer === "isya" ? "#FFFFFF" : sky().ink}
      />
    </Show>
  )
}

export function SunMark(props: { prayer: Prayer; done: boolean; class?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 50" class={props.class}>
      <SunShape prayer={props.prayer} done={props.done} />
    </svg>
  )
}

function SunAt(props: { prayer: Prayer; x: number; y: number }) {
  return (
    <svg x={props.x} y={props.y} width="50" height="52" viewBox="0 0 48 50">
      <SunShape prayer={props.prayer} done />
    </svg>
  )
}

function Mosque() {
  return (
    <>
      <Cloud x={24} y={20} scale={0.8} />
      <Cloud x={236} y={34} scale={0.9} />
      <Hills />
      <path
        d="M34 128Q160 -10 286 128"
        fill="none"
        stroke="#fff"
        stroke-width="3"
        stroke-dasharray="2 9"
        stroke-linecap="round"
      />
      <SunAt prayer="subuh" x={12} y={98} />
      <SunAt prayer="zuhur" x={70} y={44} />
      <SunAt prayer="asar" x={135} y={26} />
      <SunAt prayer="maghrib" x={200} y={46} />
      <SunAt prayer="isya" x={258} y={98} />
      <g transform="translate(124 94)">
        <path d="M36 0C44 12 62 16 62 34V56H10V34C10 16 28 12 36 0Z" fill="#fff" />
        <path d="M36 -10v12" stroke="#D59A10" stroke-width="3" stroke-linecap="round" />
        <path d="M28 56V44a8 8 0 0 1 16 0V56Z" fill={DARK_HILL} />
        <rect x="-4" y="22" width="9" height="34" rx="2" fill="#fff" />
        <rect x="67" y="22" width="9" height="34" rx="2" fill="#fff" />
        <path d="M-6 22L.5 10L7 22ZM65 22L71.5 10L78 22Z" fill="#F58FA9" />
      </g>
    </>
  )
}

function Book() {
  return (
    <>
      <circle cx="160" cy="92" r="82" fill="#E2F3EA" />
      <circle cx="160" cy="92" r="58" fill="#F6F3C4" />
      <circle cx="160" cy="92" r="36" fill="#FFD04A" />
      <Cloud x={20} y={30} scale={0.9} />
      <Cloud x={244} y={22} scale={0.8} />
      <Hills />
      <g transform="translate(160 108)">
        <path d="M0 16C-22 2-52 2-74 10V62C-52 54-22 54 0 68C22 54 52 54 74 62V10C52 2 22 2 0 16Z" fill="#0F4D2D" />
        <path d="M0 12C-20 -2-48 -2-68 5V54C-48 47-20 48 0 60Z" fill="#fff" />
        <path d="M0 12C20 -2 48 -2 68 5V54C48 47 20 48 0 60Z" fill="#FFF7DC" />
        <g stroke="#A9D3B1" stroke-width="3" stroke-linecap="round" fill="none">
          <path d="M-56 15Q-32 10-12 21M-56 27Q-32 22-12 33M-56 39Q-36 35-24 39" />
          <path d="M56 15Q32 10 12 21M56 27Q32 22 12 33" />
        </g>
        <path d="M42 -1V26L49 20L56 27V1Z" fill="#F58FA9" />
      </g>
    </>
  )
}

function BrokenChain() {
  return (
    <>
      <circle cx="206" cy="104" r="92" fill="#FFE08F" />
      <circle cx="206" cy="104" r="64" fill="#FFD04A" />
      <circle cx="206" cy="104" r="40" fill="#FFB64D" />
      <Cloud x={28} y={24} scale={0.9} />
      <Hills />
      <path d="M206 200C196 178 232 172 214 150" stroke="#FFF7DC" stroke-width="9" fill="none" stroke-linecap="round" />
      <g fill="none" stroke="#0F4D2D" stroke-width="3" stroke-linecap="round">
        <path d="M92 62q8-9 15 0q8-9 15 0M126 40q6-7 11 0q6-7 11 0M136 78q5-6 9 0q5-6 9 0" />
      </g>
      <g transform="translate(40 128)" fill="none" stroke="#0F4D2D" stroke-width="6">
        <rect x="0" y="14" width="30" height="17" rx="8.5" />
        <path d="M52 14h7a8.5 8.5 0 0 1 0 17h-7" stroke-linecap="round" />
        <path d="M41 6l-2-7M48 6l4-7M41 39l-2 7M48 39l4 7" stroke-width="3.5" stroke-linecap="round" />
      </g>
    </>
  )
}

function House() {
  return (
    <>
      <circle cx="66" cy="60" r="28" fill="#FF8E5E" />
      <Cloud x={230} y={26} scale={0.9} />
      <Hills />
      <g transform="translate(104 48)">
        <path d="M10 48H112V128H10Z" fill="#fff" />
        <path d="M-4 52L61 0L126 52Z" fill="#F58FA9" />
        <path d="M-4 52H126V58H-4Z" fill="#C75A7B" />
        <rect x="50" y="82" width="26" height="46" rx="13" fill={DARK_HILL} />
        <circle cx="70" cy="106" r="2.5" fill="#FFD04A" />
        <rect x="21" y="70" width="20" height="22" rx="4" fill="#CDE9F8" />
        <rect x="85" y="70" width="20" height="22" rx="4" fill="#CDE9F8" />
        <path d="M31 70v22M21 81h20M95 70v22M85 81h20" stroke="#fff" stroke-width="2.5" />
      </g>
      <g transform="translate(258 78) rotate(12)">
        <path d="M0 0V62" stroke="#8A5A2B" stroke-width="6" stroke-linecap="round" />
        <path d="M-12 60H12L19 94H-19Z" fill="#FFD04A" />
        <path d="M-12 60H12V67H-13Z" fill="#CE5A2F" />
        <path d="M-7 72L-9 92M1 72V92M8 72L10 92" stroke="#D59A10" stroke-width="2.5" stroke-linecap="round" />
      </g>
      <g fill="#fff">
        <path d="M292 148l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" />
        <path d="M82 142l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" />
      </g>
    </>
  )
}

function Person(props: { x: number; y: number; scale: number; skin: string; cloth: string; hair?: string }) {
  return (
    <g transform={`translate(${props.x} ${props.y}) scale(${props.scale})`}>
      <path d="M-26 74Q-26 26 0 26T26 74Z" fill={props.cloth} />
      <Show
        when={props.hair}
        fallback={
          <>
            <path d="M-21 40Q-24-14 0-14T21 40Q0 52-21 40Z" fill={props.cloth} />
            <circle cy="6" r="12.5" fill={props.skin} />
          </>
        }
      >
        <circle cy="6" r="15" fill={props.skin} />
        <path d="M-16 3Q-15-15 0-15T16 3Q0-5-16 3Z" fill={props.hair} />
      </Show>
    </g>
  )
}

function Family() {
  return (
    <>
      <circle cx="160" cy="100" r="86" fill="#E3E1F1" />
      <circle cx="160" cy="100" r="60" fill="#FFEDB3" />
      <circle cx="160" cy="100" r="38" fill="#FFD04A" />
      <Cloud x={24} y={26} scale={0.9} />
      <Cloud x={240} y={34} scale={0.8} />
      <path d="M0 150Q80 122 170 142T320 132V200H0Z" fill={LIGHT_HILL} />
      <Person x={118} y={92} scale={1.15} skin="#D9A07A" cloth="#0F4D2D" hair="#3A2A20" />
      <Person x={202} y={96} scale={1.1} skin="#E8B48F" cloth="#F58FA9" />
      <Person x={160} y={124} scale={0.8} skin="#D9A07A" cloth="#FFB64D" hair="#3A2A20" />
      <path d="M0 172Q90 160 190 170T320 162V200H0Z" fill={DARK_HILL} />
    </>
  )
}

type Scene = HabitKind | "group"

const SCENES: Record<Scene, { sky: string; draw: () => JSX.Element }> = {
  check: { sky: "#F8D8E1", draw: () => <Mosque /> },
  count: { sky: "#CDE9F8", draw: () => <Book /> },
  quit: { sky: "#FFEDB3", draw: () => <BrokenChain /> },
  tasks: { sky: "#FFD3BD", draw: () => <House /> },
  group: { sky: "#CFD3F3", draw: () => <Family /> },
}

export function HabitArt(props: { scene: Scene; class?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      class={cn("block w-full", props.class)}
      style={{ background: SCENES[props.scene].sky }}
    >
      {SCENES[props.scene].draw()}
    </svg>
  )
}

// Behind the day count at the top of the Habit page.
export function Sunrise() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 390 206"
      preserveAspectRatio="xMidYMax slice"
      class="absolute inset-0 size-full bg-[#CDE9F8]"
    >
      <circle cx="292" cy="126" r="130" fill="#DFF1E2" />
      <circle cx="292" cy="126" r="94" fill="#F6F3C4" />
      <circle cx="292" cy="126" r="60" fill="#FFD98C" />
      <path d="M0 146Q120 118 240 138T390 128V206H0Z" fill={LIGHT_HILL} />
      <path d="M0 170Q100 150 210 166T390 156V206H0Z" fill={DARK_HILL} />
    </svg>
  )
}
