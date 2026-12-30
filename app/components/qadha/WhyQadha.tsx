import { For } from "solid-js"
import { ExternalLink } from "@lucide/solid"
import { focusRing, TINTS } from "~/components/habits/parts"
import { t } from "~/lib/i18n"
import { cn } from "~/lib/utils"

// Why missed prayers and fasts are made up: the hadith, a book of each madhhab, and who disagrees.
// Every line is a paraphrase of the linked page, so change the two together.
const MADHHABS = [
  { key: "hanafi", source: "Ibn Nujaym, al-Bahr ar-Ra'iq 2/86", url: "https://shamela.ws/book/12227/489" },
  { key: "maliki", source: "Ibn 'Abd al-Barr, al-Istidhkar 1/77", url: "https://shamela.ws/book/1722/67" },
  { key: "shafii", source: "an-Nawawi, al-Majmu' 3/71", url: "https://shamela.ws/book/2186/1201" },
  { key: "hanbali", source: "Ibn Qudamah, al-Mughni 2/332", url: "https://shamela.ws/book/8463/780" },
] as const

function Source(props: { url: string; label: string }) {
  return (
    <a
      href={props.url}
      target="_blank"
      rel="noopener"
      class={cn("relative mt-1.5 inline-flex items-center gap-1 rounded-md text-sm font-semibold text-secondary-foreground after:absolute after:-inset-x-1 after:-inset-y-2.5", focusRing)}
    >
      {props.label}
      <ExternalLink class="size-3.5 shrink-0" aria-hidden="true" />
    </a>
  )
}

export function WhyQadha() {
  return (
    <div class="space-y-6 leading-relaxed">
      <blockquote class="rounded-[18px] px-4 py-3.5" style={{ background: TINTS[1].fill }}>
        <p class="text-lg leading-snug font-bold">{t("whyQadha.hadith")}</p>
        <Source url="https://sunnah.com/bukhari:597" label="Bukhari 597, Muslim 684" />
      </blockquote>

      <section>
        <h2 class="text-lg font-bold">{t("whyQadha.agree")}</h2>
        <ul class="mt-3 space-y-2">
          <For each={MADHHABS}>
            {(madhhab) => (
              <li class="rounded-[14px] bg-muted px-3.5 py-3">
                <h3 class="font-bold">{t(`whyQadha.${madhhab.key}.name`)}</h3>
                <p>{t(`whyQadha.${madhhab.key}.text`)}</p>
                <Source url={madhhab.url} label={madhhab.source} />
              </li>
            )}
          </For>
        </ul>
        <p class="mt-3 text-sm text-muted-foreground">{t("whyQadha.differ")}</p>
      </section>

      <section>
        <h2 class="text-lg font-bold">{t("whyQadha.womenTitle")}</h2>
        <p class="mt-1">{t("whyQadha.women")}</p>
        <Source url="https://sunnah.com/muslim:335c" label="Muslim 335" />
      </section>

      <section>
        <h2 class="text-lg font-bold">{t("whyQadha.paceTitle")}</h2>
        <p class="mt-1">{t("whyQadha.pace")}</p>
        <Source url="https://shamela.ws/book/8463/437" label="Ibn Qudamah, al-Mughni 1/439" />
      </section>

      <p class="text-sm text-muted-foreground">{t("whyQadha.ask")}</p>
    </div>
  )
}
