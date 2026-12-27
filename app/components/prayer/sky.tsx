import type { JSX } from "@solidjs/web"
import type { Prayer } from "~/lib/queries/use-remaining"

// The sky at each prayer time, from the "Tombol matahari" design: band colour, scenery behind the
// row, the sun (or moon) that logs a qadha, and the line that marks the prayer in the calendar.
interface Sky {
  band: string
  line: string
  scenery: () => JSX.Element
  // Drawn around the button and not pressed with it.
  around: () => JSX.Element
  shape: (color: string) => JSX.Element
  face: string
  edge: string
  // Thickness of the edge below the face.
  depth: number
  ink: string
  // Where the plus sits.
  center: [number, number]
}

const STAR =
  "M24 2L30.4 8.5L39.6 8.4L39.5 17.6L46 24L39.5 30.4L39.6 39.6L30.4 39.5L24 46L17.6 39.5L8.4 39.6L8.5 30.4L2 24L8.5 17.6L8.4 8.4L17.6 8.5Z"

export const SKY: Record<Prayer, Sky> = {
  subuh: {
    band: "#F8D8E1",
    line: "#E58FB0",
    scenery: () => <path d="M150 80Q250 46 390 62V80Z" fill="#F3BFCD" />,
    around: () => (
      <path d="M24 5v4M9 11l3 3.5M39 11l-3 3.5" stroke="#C75A7B" stroke-width="3" stroke-linecap="round" />
    ),
    shape: (color) => <path d="M4 36a20 20 0 0 1 40 0q0 3-3 3H7q-3 0-3-3Z" fill={color} />,
    face: "#F58FA9",
    edge: "#C75A7B",
    depth: 3,
    ink: "#54122B",
    center: [24, 28],
  },
  zuhur: {
    band: "#CDE9F8",
    line: "#62B8EA",
    scenery: () => (
      <path
        d="M216 80a15 15 0 0 1 24-16 20 20 0 0 1 36 2 13 13 0 0 1 14 14ZM352 80a10 10 0 0 1 14-10 14 14 0 0 1 24-2v12Z"
        fill="#FFFFFF"
      />
    ),
    around: () => null,
    shape: (color) => <path d={STAR} fill={color} stroke={color} stroke-width="2" stroke-linejoin="round" />,
    face: "#FFD04A",
    edge: "#D59A10",
    depth: 3,
    ink: "#4A3300",
    center: [24, 24],
  },
  asar: {
    band: "#FFEDB3",
    line: "#F1BF33",
    scenery: () => <path d="M170 80Q250 52 320 70T390 60V80Z" fill="#FBDC86" />,
    around: () => (
      <circle
        cx="24"
        cy="24"
        r="22.5"
        fill="none"
        stroke="#FFB64D"
        stroke-width="2"
        stroke-dasharray="1 5.7"
        stroke-linecap="round"
      />
    ),
    shape: (color) => <circle cx="24" cy="24" r="18.5" fill={color} />,
    face: "#FFB64D",
    edge: "#D28318",
    depth: 3,
    ink: "#4A2700",
    center: [24, 24],
  },
  maghrib: {
    band: "#FFD3BD",
    line: "#EF8558",
    scenery: () => (
      <path
        d="M196 60h70M180 70h110M330 70h60M214 50h30"
        stroke="#FFB594"
        stroke-width="4"
        stroke-linecap="round"
      />
    ),
    around: () => <path d="M9 41h30M17 47h14" stroke="#CE5A2F" stroke-width="3" stroke-linecap="round" />,
    shape: (color) => <path d="M5 29a19 19 0 0 1 38 0q0 3-3 3H8q-3 0-3-3Z" fill={color} />,
    face: "#FF8E5E",
    edge: "#CE5A2F",
    depth: 2,
    ink: "#4F1500",
    center: [24, 22],
  },
  isya: {
    band: "#CFD3F3",
    line: "#6A72C8",
    scenery: () => (
      <g fill="#FFFFFF">
        <circle cx="196" cy="20" r="2" />
        <circle cx="232" cy="52" r="1.8" />
        <circle cx="262" cy="18" r="1.6" />
        <circle cx="288" cy="60" r="2" />
        <circle cx="374" cy="14" r="1.8" />
        <circle cx="176" cy="60" r="1.5" />
      </g>
    ),
    around: () => <circle cx="31" cy="18" r="11.5" fill="#FFFFFF" />,
    shape: (color) => (
      <path
        d="M27 4a20 20 0 1 0 17 27A16 16 0 0 1 27 4Z"
        fill={color}
        stroke={color}
        stroke-width="2"
        stroke-linejoin="round"
      />
    ),
    face: "#7D86DA",
    edge: "#4C54A8",
    depth: 3,
    ink: "#262B70",
    center: [31, 18],
  },
}

// The prayer's sun or moon by itself, inside an <svg viewBox="0 0 48 50">.
export function SunBody(props: { prayer: Prayer }) {
  const sky = () => SKY[props.prayer]
  return (
    <>
      {/* The rays and the horizon belong to the shape; the other surroundings only frame the button. */}
      {(props.prayer === "subuh" || props.prayer === "maghrib") && sky().around()}
      <g transform={`translate(0 ${sky().depth})`}>{sky().shape(sky().edge)}</g>
      {sky().shape(sky().face)}
    </>
  )
}

// Stands in for the prayer's name.
export function PrayerIcon(props: { prayer: Prayer; label: string; class?: string }) {
  return (
    <svg role="img" aria-label={props.label} viewBox="0 0 48 50" class={props.class}>
      <title>{props.label}</title>
      <SunBody prayer={props.prayer} />
    </svg>
  )
}

export function SunButton(props: { prayer: Prayer; label: string; onClick: () => void }) {
  const sky = () => SKY[props.prayer]
  const plus = () => {
    const [x, y] = sky().center
    return `M${x - 6} ${y}h12M${x} ${y - 6}v12`
  }
  return (
    <button
      type="button"
      aria-label={props.label}
      onClick={() => props.onClick()}
      class="group grid size-14 shrink-0 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-foreground"
    >
      <svg aria-hidden="true" width="46" height="46" viewBox="0 0 48 50">
        {sky().around()}
        <g transform={`translate(0 ${sky().depth})`}>{sky().shape(sky().edge)}</g>
        <g class="transition-transform group-active:translate-y-[2px]">
          {sky().shape(sky().face)}
          <path d={plus()} stroke={sky().ink} stroke-width="3" stroke-linecap="round" />
        </g>
      </svg>
    </button>
  )
}

// A fast made up, in the fasting button and on the calendar.
export function Moon(props: { class?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" class={props.class}>
      <path
        d="M13 2.5a9.5 9.5 0 1 0 8.5 13A8 8 0 0 1 13 2.5Z"
        fill="#FFD04A"
        stroke="#D59A10"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
    </svg>
  )
}
