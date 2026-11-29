/**
 * What a link in formatted text may point to, the same rule the server renders by: web addresses
 * (`http`, `https`) and paths of the app. A typed `www.example.com` becomes `https://…`; anything
 * else (`mailto:`, `javascript:`, `//host` …) is refused, so it never turns into a link.
 */
export function normalizeLinkAddress(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  if (/^https?:\/\/[^\s/$.?#][^\s]*$/i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("//")) return null;
  // A bare domain such as www.dndbeyond.com/sources: a web address without its scheme.
  return /^[^\s/]+\.[^\s/]{2,}(\/\S*)?$/i.test(value) ? `https://${value}` : null;
}
