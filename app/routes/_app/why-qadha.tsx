import { WhyQadha } from "~/components/qadha/WhyQadha"
import { Page } from "~/components/screens"
import { t } from "~/lib/i18n"

// The first step of the qadha setup, to read again afterwards.
export default function WhyQadhaPage() {
  return (
    <Page title={t("whyQadha.title")} back="/log">
      <WhyQadha />
    </Page>
  )
}
