import { nextTick } from "vue";

/**
 * After a refused submit: moves focus to the first field marked `aria-invalid="true"` inside `root`
 * (the form; the whole document without one), once the error texts have rendered. Focusing scrolls
 * the field into view, and the screen reader reads its label and error (FormField wires both).
 * Returns whether a field was found.
 */
export async function focusFirstInvalid(root?: ParentNode | null): Promise<boolean> {
  await nextTick();
  const field = (root ?? document).querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!field) return false;
  field.focus();
  return true;
}
