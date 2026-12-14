import { StatBlockSchema } from "#src/modules/actors/domain/dto/StatBlockDto";

/**
 * The stat block parts of a record of an export's `actors.json` (or a stat block written into a
 * template): only the parts a stat block has; what the import's schema refuses makes it invalid.
 */
export function statBlockOfRecord(record: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!record) return undefined;

  return Object.fromEntries(Object.keys(StatBlockSchema.shape).filter((part) => part in record).map((part) => [part, record[part]]));
}
