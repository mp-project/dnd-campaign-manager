<script setup lang="ts">
/**
 * The page of an invitation email's link (`/invitations/accept#token=…`). The token moves from the
 * address into this tab's session storage and out of the URL, so it stays out of the history and of
 * the sign-in's `redirect`. First it shows the invitation itself (public preview by token: campaign,
 * who invited, role, until when), also before signing in; then "Anmelden" and "Konto erstellen" side
 * by side, or, signed in, accept (opens the campaign) and decline. An account that joined already
 * sees that in green and is led to the campaign a moment later. Errors say what to do (other
 * account, expired, answered meanwhile, unconfirmed); a closed invitation only says why. A used-up
 * token is forgotten; after a 404 (often the wrong account) it stays, and the page offers to sign in
 * with another account. A damaged link counts as none and also discards a stored token, so it never
 * answers an older invitation.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { meQuery, signOut } from "@/core/auth/session";
import { roleMessageKey } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import BrandLayout from "@/layouts/BrandLayout.vue";

import { joinedCampaignPath } from "../answer";
import { acceptInvitationByToken, declineInvitationByToken } from "../api";
import { errorMessageKey, isApiError } from "@/core/api/errors";
import { isUsedUpInvitationError, useInvitationErrorText } from "../errors";
import { invitationPreviewQuery, myInvitationsQuery } from "../queries";

const STORAGE_KEY = "questaria.invitation-token";
/** How long the note "joined already" shows before the campaign opens. */
const JOINED_REDIRECT_MS = 2500;
const HERE = "/invitations/accept";

const { t } = useAppI18n();
const { date } = useFormat();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const me = useQuery({ ...meQuery, retry: false });
const signedIn = computed(() => !!me.data.value);

function stored(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
function store(value: string | null): void {
  try {
    if (value) sessionStorage.setItem(STORAGE_KEY, value);
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Without storage the token lives as long as this page.
  }
}

/**
 * The token of the address: a string, `"damaged"` for a link that names a token but carries none
 * that can be read, or null for an address without one (then the stored token counts).
 */
function tokenOfAddress(hash: string): string | "damaged" | null {
  if (!/(?:^#|&)token=/.test(hash)) return null;
  const raw = /(?:^#|&)token=([^&]*)/.exec(hash)?.[1] ?? "";
  try {
    const decoded = decodeURIComponent(raw).trim();
    return decoded ? decoded : "damaged";
  } catch {
    return "damaged";
  }
}
const fromAddress = tokenOfAddress(route.hash);
// A damaged link must never fall back to an older stored token: that would answer another invitation.
const token = ref<string | null>(fromAddress === "damaged" ? null : (fromAddress ?? stored()));
const preview = useQuery(
  computed(() => ({ ...invitationPreviewQuery(token.value ?? ""), enabled: !!token.value, retry: false })),
);
const invitation = computed(() => (preview.data.value?.state === "open" ? preview.data.value : null));
const closedText = computed(() => {
  if (preview.data.value?.state === "closed") {
    const reason = preview.data.value.reason;
    if (reason === "campaignReadOnly") return t("campaign-invitations.accept.closedReadOnly");
    return reason === "expired" ? t("campaign-invitations.accept.closedExpired") : t("campaign-invitations.accept.closedChanged");
  }
  if (isApiError(preview.error.value) && preview.error.value.status === 404) return t("campaign-invitations.accept.notFound");
  return "";
});

onMounted(() => {
  if (fromAddress === "damaged") store(null);
  else if (fromAddress) store(fromAddress);
  // Never leave a token in the address, also not a damaged one.
  if (route.hash) void router.replace({ path: HERE, hash: "" });
});

const busy = ref(false);
const failure = ref("");
/** The token was used up: the page says why and offers no second try. */
const used = ref(false);
/** The account was a member before: the campaign it leads to, shown for a moment. */
const joinedAlready = ref<string | null>(null);

const errorText = useInvitationErrorText();

const acceptMutation = useMutation({ mutationFn: (invitationToken: string) => acceptInvitationByToken(invitationToken) });
const declineMutation = useMutation({ mutationFn: (invitationToken: string) => declineInvitationByToken(invitationToken) });

async function accept(): Promise<void> {
  if (!token.value) return;
  busy.value = true;
  failure.value = "";
  try {
    const { campaignId, alreadyMember } = await acceptMutation.mutateAsync(token.value);
    store(null);
    const target = await joinedCampaignPath(queryClient, campaignId);
    if (alreadyMember) {
      joinedAlready.value = target;
      // A pause to read the note, not a movement: nothing for the animation frameworks.
      await new Promise((resolve) => setTimeout(resolve, JOINED_REDIRECT_MS));
      // The person may have used the button meanwhile.
      if (router.currentRoute.value.path !== HERE) return;
    }
    await router.push(target);
  } catch (error) {
    failure.value = errorText(error);
    // A used-up token is of no use for any account; after a 404 the right one may still sign in.
    if (isUsedUpInvitationError(error)) {
      store(null);
      used.value = true;
    }
    otherAccount.value = isApiError(error) && error.status === 404;
  } finally {
    busy.value = false;
  }
}

/** Declined: the token is used up; the page says so and leads to the dashboard. */
const declined = ref(false);
async function decline(): Promise<void> {
  if (!token.value) return;
  busy.value = true;
  failure.value = "";
  try {
    await declineMutation.mutateAsync(token.value);
    store(null);
    declined.value = true;
    await queryClient.invalidateQueries({ queryKey: myInvitationsQuery.queryKey });
  } catch (error) {
    failure.value = errorText(error);
    if (isUsedUpInvitationError(error)) {
      store(null);
      used.value = true;
    }
    otherAccount.value = isApiError(error) && error.status === 404;
  } finally {
    busy.value = false;
  }
}

const passOn = { redirect: HERE };

// Signed in with another account than the invited one: sign out here and come back after signing in.
const otherAccount = ref(false);
async function switchAccount(): Promise<void> {
  busy.value = true;
  await signOut(queryClient).catch(() => undefined);
  await router.push({ name: "auth-login", query: passOn });
}
</script>

<template>
  <BrandLayout
    :title="t('campaign-invitations.accept.title')"
    :subtitle="t('campaign-invitations.accept.subtitle')"
  >
    <InfoNote
      v-if="!token"
      tone="warn"
    >
      {{ t("campaign-invitations.accept.noToken") }}
    </InfoNote>

    <SkeletonSwitch
      v-else
      :loading="preview.isPending.value"
    >
      <template #skeleton>
        <div class="card flex flex-col gap-3 p-4">
          <Skeleton
            shape="heading"
            width="70%"
          />
          <Skeleton :lines="2" />
          <div class="mt-2 flex gap-3">
            <Skeleton
              shape="chip"
              width="9rem"
            />
            <Skeleton
              shape="chip"
              width="7rem"
            />
          </div>
        </div>
      </template>

      <InfoNote
        v-if="closedText"
        tone="warn"
        announce
      >
        {{ closedText }}
      </InfoNote>
      <InfoNote
        v-else-if="preview.isError.value"
        tone="danger"
        announce
      >
        {{ t(errorMessageKey(preview.error.value)) }}
      </InfoNote>

      <template v-else-if="invitation">
        <section
          class="card flex flex-col gap-2 p-4 md:p-5"
          :aria-label="t('campaign-invitations.accept.card')"
        >
          <p class="eyebrow text-brand">
            {{ t("campaign-invitations.accept.card") }}
          </p>
          <h2 class="flex items-center gap-2 font-heading text-[1.375rem] leading-tight text-heading">
            <Icon
              name="nav-kampagne"
              :size="24"
              class="shrink-0 text-brand"
            />{{ invitation.campaignName }}
          </h2>
          <p class="text-ink-2">
            {{
              invitation.invitedByName
                ? t("campaign-invitations.mine.from", { name: invitation.invitedByName, role: t(roleMessageKey(invitation.role)) })
                : t("campaign-invitations.mine.fromUnknown", { role: t(roleMessageKey(invitation.role)) })
            }}
          </p>
          <p
            v-if="invitation.characterName"
            class="flex items-center gap-2 text-ink-2"
          >
            <Icon
              name="nav-charaktere"
              :size="18"
              class="shrink-0 text-gold"
            />{{ t("campaign-invitations.accept.character", { name: invitation.characterName }) }}
          </p>
          <p class="meta">
            {{ t("campaign-invitations.mine.until", { date: date(invitation.expiresAt, "date") }) }}
          </p>
        </section>

        <SkeletonSwitch
          v-if="me.isPending.value"
          class="mt-6"
          loading
        >
          <template #skeleton>
            <div class="flex justify-center gap-3">
              <Skeleton
                shape="chip"
                width="11rem"
              />
              <Skeleton
                shape="chip"
                width="8rem"
              />
            </div>
          </template>
        </SkeletonSwitch>

        <template v-else-if="!signedIn">
          <p class="mt-5 text-center text-ink-2">
            {{ t("campaign-invitations.accept.signInToAnswer") }}
          </p>
          <!-- Both ways in weigh the same: a new player is as welcome as one with an account. -->
          <div class="mt-5 grid gap-3 sm:grid-cols-2">
            <BaseButton
              block
              icon="ui-key"
              :to="{ name: 'auth-login', query: passOn }"
            >
              {{ t("campaign-invitations.accept.signIn") }}
            </BaseButton>
            <BaseButton
              block
              icon="aktion-hinzufuegen"
              :to="{ name: 'auth-register', query: passOn }"
            >
              {{ t("campaign-invitations.accept.register") }}
            </BaseButton>
          </div>
        </template>

        <template v-else-if="joinedAlready">
          <InfoNote
            tone="ok"
            announce
            class="mt-5"
          >
            {{ t("campaign-invitations.accept.joinedAlready") }}
          </InfoNote>
          <div class="mt-6 flex justify-center">
            <BaseButton
              variant="primary"
              :to="joinedAlready"
            >
              {{ t("campaign-invitations.accept.toCampaign") }}
            </BaseButton>
          </div>
        </template>

        <template v-else-if="declined">
          <InfoNote
            tone="info"
            announce
            class="mt-5"
          >
            {{ t("campaign-invitations.accept.declined") }}
          </InfoNote>
          <div class="mt-6 flex justify-center">
            <BaseButton to="/dashboard">
              {{ t("campaign-invitations.accept.toDashboard") }}
            </BaseButton>
          </div>
        </template>

        <template v-else>
          <p class="mt-5 text-center text-ink-2">
            {{ t("campaign-invitations.accept.signedInAs", { name: me.data.value?.displayName ?? "", email: me.data.value?.email ?? "" }) }}
          </p>
          <InfoNote
            v-if="failure"
            tone="danger"
            announce
            class="mt-4"
          >
            {{ failure }}
          </InfoNote>
          <div class="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <BaseButton
              v-if="!used"
              variant="primary"
              icon="ui-check"
              :loading="busy"
              @click="accept"
            >
              {{ t("campaign-invitations.accept.submit") }}
            </BaseButton>
            <BaseButton
              v-if="!used"
              :disabled="busy"
              @click="decline"
            >
              {{ t("campaign-invitations.accept.decline") }}
            </BaseButton>
            <BaseButton
              v-if="otherAccount"
              icon="aktion-abmelden"
              :disabled="busy"
              @click="switchAccount"
            >
              {{ t("campaign-invitations.accept.switchAccount") }}
            </BaseButton>
            <BaseButton
              v-else-if="used"
              to="/dashboard"
            >
              {{ t("campaign-invitations.accept.toDashboard") }}
            </BaseButton>
          </div>
        </template>
      </template>
    </SkeletonSwitch>
  </BrandLayout>
</template>
