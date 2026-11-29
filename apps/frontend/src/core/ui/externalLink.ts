import { reactive } from "vue";

/**
 * Leaving the app asks first: one `<ExternalLinkDialog />` in App.vue shows the full address with
 * its domain set apart, any component asks with `confirmExternalLink(href)`. No redirect route is
 * involved, so there is no open redirect to abuse.
 */
export const externalLink = reactive<{ href: string | null }>({ href: null });

/** Only web addresses leave through the dialog; anything else is not a link to follow. */
export function isWebAddress(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    // Not an absolute address (a path, a broken value): nothing to leave for.
    return false;
  }
}

/** A web address on the app's own origin opens in the app; returns its path, else null. */
export function inAppPath(href: string, origin: string = window.location.origin): string | null {
  try {
    const url = new URL(href, origin);
    return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : null;
  } catch {
    // Broken address: treat it as foreign so the dialog shows it as it is.
    return null;
  }
}

export function confirmExternalLink(href: string): void {
  if (isWebAddress(href)) externalLink.href = href;
}

export function closeExternalLink(): void {
  externalLink.href = null;
}
