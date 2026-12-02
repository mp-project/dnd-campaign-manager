/** Edit routes of a campaign start with the campaign; those of global content (null) don't. */
export function editRoutePrefix(campaignId: string | null): string {
  return campaignId === null ? "" : `/campaigns/${campaignId}`;
}
