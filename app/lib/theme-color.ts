import { onSettled } from "solid-js"

// The phone's status bar continues this colour, instead of the app's green, while the screen is open.
export function useThemeColor(color: string) {
  onSettled(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (!meta) return
    const previous = meta.content
    meta.content = color
    return () => {
      meta.content = previous
    }
  })
}
