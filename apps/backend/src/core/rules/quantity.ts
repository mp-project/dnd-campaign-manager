import { z } from "zod";

/** A number or dice, optionally multiplied and with a bonus: `3`, `2d6`, `4d6 x 10`, `1d4 + 1`. */
const QUANTITY_EXPRESSION = /^(?:\d{1,5}|\d{1,2}d(?:4|6|8|10|12|20|100)(?:\s*[x*]\s*\d{1,5})?(?:\s*[+-]\s*\d{1,5})?)$/;

/** How many of something drop (loot, rewards): a number or a dice expression, rolled at the table. */
export const quantityDto = z.string().trim().regex(QUANTITY_EXPRESSION, { message: "Use a number or dice such as 2d6 x 10" });
