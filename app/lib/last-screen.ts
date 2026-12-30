// Settings can be opened from the habits and from the qadha page, and goes back to the one it came from.
let last: "/habits" | "/log" = "/habits"

export function rememberScreen(pathname: string) {
  if (/^\/(log|history)/.test(pathname)) last = "/log"
  else if (pathname.startsWith("/habits")) last = "/habits"
}

export const lastScreen = () => last
