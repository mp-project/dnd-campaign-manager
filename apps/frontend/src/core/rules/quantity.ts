/** A number or dice, optionally multiplied and with a bonus: `3`, `2d6`, `4d6 x 10`, `1d4 + 1` (as the API takes it, `#core/rules/quantity`). */
const QUANTITY_EXPRESSION = /^(?:\d{1,5}|\d{1,2}d(?:4|6|8|10|12|20|100)(?:\s*[x*]\s*\d{1,5})?(?:\s*[+-]\s*\d{1,5})?)$/;

/** A quantity as typed, in the API's terms: `W` (German dice) becomes `d`, `×` becomes `x`. */
export const quantityOf = (value: string) => value.trim().replace(/[wW]/g, "d").replace("×", "x");

/** Whether a typed quantity (loot, rewards) is one the API takes. */
export const isQuantity = (value: string) => QUANTITY_EXPRESSION.test(quantityOf(value));
