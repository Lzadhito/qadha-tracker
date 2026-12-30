import { useNavigate } from "@solidjs/router"
import { Step } from "~/components/onboarding/Step"
import { WhyQadha } from "~/components/qadha/WhyQadha"
import { t } from "~/lib/i18n"

export default function Why() {
  const navigate = useNavigate()
  return (
    <Step title={t("whyQadha.title")} subtitle={t("whyQadha.subtitle")} back="/log" onNext={() => navigate("/onboarding/basics")}>
      <WhyQadha />
    </Step>
  )
}
