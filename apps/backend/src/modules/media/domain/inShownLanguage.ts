import { shownLanguage } from "#core/content/shownLanguage";
import type { AssetMediaWithFile } from "#src/modules/media/domain/repository/MediaRepository";

/**
 * The files of content as a reader sees them: those of the language shown take the place of the
 * shared ones of their role; shared files carry their texts in that language.
 */
export function inShownLanguage(rows: readonly AssetMediaWithFile[]): AssetMediaWithFile[] {
  const language = shownLanguage();
  const place = ({ assignment }: AssetMediaWithFile) => `${assignment.assetId}:${assignment.role}`;
  const own = new Set(rows.filter(({ assignment }) => language && assignment.language === language).map(place));

  return rows
    .filter((row) => (own.has(place(row)) ? row.assignment.language === language : row.assignment.language === null))
    .map((row) => {
      const texts = language ? row.assignment.translations[language] : undefined;

      return texts ? { ...row, assignment: { ...row.assignment, ...texts } } : row;
    });
}
