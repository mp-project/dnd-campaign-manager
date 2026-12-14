import { computed } from "vue";

import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { sessionsQuery } from "@/modules/sessions/queries";

/**
 * The sessions the viewer reads, to name entries' sessions and to choose one; newest start first,
 * without those called off. A session the viewer doesn't read is "a session".
 */
export function useSessionOptions(campaignId: () => string | null) {
  const { t } = useAppI18n();
  const query = useCampaignQuery(campaignId, (id) => sessionsQuery(id));
  const sessions = computed(() => [...(query.data.value ?? [])].sort((a, b) => b.startsAt.localeCompare(a.startsAt)));
  const byId = computed(() => new Map(sessions.value.map((session) => [session.id, session])));
  const labelOf = (session: { number: number; name: string }) =>
    t("chronicle.session", { number: session.number, name: session.name });

  return {
    sessions,
    sessionOf: (sessionId: string) => byId.value.get(sessionId) ?? null,
    labelOf: (sessionId: string) => {
      const session = byId.value.get(sessionId);
      return session ? labelOf(session) : t("chronicle.sessionUnknown");
    },
    options: computed(() =>
      sessions.value.filter((session) => session.state !== "CANCELLED").map((session) => ({ value: session.id, label: labelOf(session) })),
    ),
  };
}
