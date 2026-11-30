/**
 * Removes the cookies whose names match `pattern` on this host and on the domains above it
 * (trackers often set them on the top one).
 */
export function removeCookies(pattern: RegExp): void {
  const names = document.cookie
    .split(";")
    .map((part) => part.split("=")[0]?.trim() ?? "")
    .filter((name) => pattern.test(name));
  if (names.length === 0) return;

  const labels = window.location.hostname.split(".");
  const domains = [undefined, ...labels.slice(0, -1).map((_, index) => `.${labels.slice(index).join(".")}`)];
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; Path=/${domain ? `; Domain=${domain}` : ""}`;
    }
  }
}
