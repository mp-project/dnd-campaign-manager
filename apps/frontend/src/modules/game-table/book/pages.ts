/** The spread a page (from 0) lies on, with one or two pages side by side. */
export const spreadOf = (page: number, perSpread: number): number => Math.floor(page / perSpread);

/** How many spreads the pages fill; an empty chapter still has one. */
export const spreadCount = (pages: number, perSpread: number): number => Math.max(1, Math.ceil(pages / perSpread));

/** Two pages side by side need room for a readable line each. */
export const pagesPerSpread = (width: number): 1 | 2 => (width >= 820 ? 2 : 1);
