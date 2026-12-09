import { useAppI18n } from "@/core/i18n";

import { signed } from "./model";

/** Points written out with their sign ("+19 Punkte", "−1 Punkt", "±0 Punkte"), never as a bare value. */
export function useReputationPoints(): (value: number) => string {
  const { t } = useAppI18n();
  return (value) => t("reputation.points", Math.abs(value), { points: signed(value) });
}
