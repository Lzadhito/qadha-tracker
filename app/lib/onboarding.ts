import type { FastingPhaseData, PrayerPhaseData } from "~/components/onboarding/PhaseEditor"
import type { Prayer } from "./queries/use-remaining"

// Answers so far, kept in sessionStorage until the review step submits them.
export interface OnboardingAnswers {
  birthYear?: number
  gender?: "male" | "female"
  balighAge?: number
  balighCertain?: boolean
  // Either phases or direct counts, whichever way the user chose.
  prayerPhases?: PrayerPhaseData[]
  prayerDirectCounts?: Record<Prayer, number>
  fastingPhases?: FastingPhaseData[]
  avgCycleDays?: number
  avgPeriodDays?: number
  avgPeriodInRamadan?: number
}

const KEY = "onboarding"

export const currentYear = () => new Date().getFullYear()

export function getAnswers(): OnboardingAnswers {
  return JSON.parse(sessionStorage.getItem(KEY) || "{}")
}

// An answer set to undefined is dropped.
export function saveAnswers(answers: OnboardingAnswers) {
  sessionStorage.setItem(KEY, JSON.stringify({ ...getAnswers(), ...answers }))
}

export function startAnswers(answers: OnboardingAnswers) {
  sessionStorage.setItem(KEY, JSON.stringify(answers))
}

export function clearAnswers() {
  sessionStorage.removeItem(KEY)
}

export function birthYearOf(answers: OnboardingAnswers): number {
  return answers.birthYear ?? currentYear() - 25
}

export function balighYearOf(answers: OnboardingAnswers): number {
  return birthYearOf(answers) + (answers.balighAge ?? 15)
}
