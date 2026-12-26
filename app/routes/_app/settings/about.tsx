import { Page } from "~/components/screens"
import { t } from "~/lib/i18n"

export default function About() {
  return (
    <Page title={t("about.title")} back="/settings">
      <section class="space-y-3 leading-relaxed">
        <h2 class="text-lg font-bold">{t("about.howWeHandle")}</h2>
        <p>{t("about.p1")}</p>
        <p>{t("about.p2")}</p>
        <p>{t("about.p3")}</p>
      </section>
      <footer class="space-y-1 border-t border-border pt-4 text-sm text-muted-foreground">
        <p>{t("about.version")}</p>
        <p>{t("about.disclaimer")}</p>
      </footer>
    </Page>
  )
}
