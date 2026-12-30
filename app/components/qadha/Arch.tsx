// The arch of a mosque door.
export function Arch(props: { class?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={props.class}
    >
      <path d="M4 21V11c0-4 4-5 8-9 4 4 8 5 8 9v10" />
      <path d="M9 21v-6a3 3 0 0 1 6 0v6" />
    </svg>
  )
}
