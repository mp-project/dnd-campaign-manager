import { nextTick } from "vue";

/** Opens a `SelectInput` (its field or an element around it) and chooses the option with this value. */
export async function chooseOption(element: Element, value: string): Promise<void> {
  const field = element.matches("[role=combobox]") ? (element as HTMLElement) : element.querySelector<HTMLElement>("[role=combobox]")!;
  field.click();
  await nextTick();
  field.parentElement!.querySelector<HTMLElement>(`[role=option][data-value="${value}"]`)!.click();
  await nextTick();
}
