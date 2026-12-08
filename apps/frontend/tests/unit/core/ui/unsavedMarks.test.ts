import { describe, expect, it } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";

import TabNav from "@/components/page/TabNav.vue";
import { useLeaveGuard } from "@/core/ui/leaveGuard";
import { provideUnsavedMarks } from "@/core/ui/unsavedMarks";
import { useVersionedForm } from "@/core/ui/versionedForm";

import { mountWithApp } from "../../helpers/mount";

async function setup() {
  const typed = ref(false);
  const stored = ref({ name: "Elaria" });
  let editing!: ReturnType<typeof useVersionedForm<{ name: string }>>;
  const Settings = defineComponent({
    setup() {
      provideUnsavedMarks();
      return () => [
        h(TabNav, {
          label: "Einstellungen",
          tabs: [
            { id: "general", label: "Allgemein", to: { name: "general" } },
            { id: "rules", label: "Tischregeln", to: { name: "rules" } },
          ],
        }),
        h(RouterView),
      ];
    },
  });
  const General = defineComponent({
    setup() {
      editing = useVersionedForm({ stored: () => stored.value, blank: () => ({ name: "" }) });
      useLeaveGuard(() => typed.value);
      return () => h("form");
    },
  });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/",
        component: Settings,
        children: [
          { path: "allgemein", name: "general", component: General },
          { path: "regeln", name: "rules", component: { render: () => h("div") } },
        ],
      },
    ],
  });
  await router.push("/allgemein");
  const { wrapper } = await mountWithApp(RouterView, { router });
  await router.isReady();
  await nextTick();
  return { wrapper, typed, stored, editing: () => editing };
}

const tip = () => document.body.querySelector(".tab-tip");

describe("unsaved marks", () => {
  it("puts a sign on the tab whose section holds unsaved input, explained on a click", async () => {
    const { wrapper, typed } = await setup();
    expect(wrapper.findAll(".tab-sign")).toHaveLength(0);

    typed.value = true;
    await nextTick();
    const signs = wrapper.findAll(".tab-sign");
    expect(signs).toHaveLength(1);
    expect(signs[0]!.classes()).toContain("tab-sign-unsaved");
    expect(signs[0]!.attributes("aria-label")).toBe("Nicht gespeichert");
    // Screen readers get the explanation with the sign, and the state with the tab.
    expect(signs[0]!.text()).toContain("sonst gehen sie verloren");
    expect(wrapper.findAll('[role="tab"]')[0]!.text()).toContain("(Nicht gespeichert)");

    await signs[0]!.trigger("click");
    await nextTick();
    expect(tip()?.textContent).toContain("noch nicht gespeichert");
    await signs[0]!.trigger("click");
    await nextTick();
    expect(tip()).toBeNull();

    typed.value = false;
    await nextTick();
    expect(wrapper.findAll(".tab-sign")).toHaveLength(0);
  });

  it("marks an open conflict instead, which wins over unsaved input", async () => {
    const { wrapper, typed, stored, editing } = await setup();
    typed.value = true;
    editing().form.name = "Elaria II";
    stored.value = { name: "Elaria III" };
    await nextTick();
    await nextTick();

    const sign = wrapper.find(".tab-sign");
    expect(sign.classes()).toContain("tab-sign-conflict");
    expect(sign.attributes("aria-label")).toBe("Gleichzeitig geändert");
    await sign.trigger("mouseenter");
    await nextTick();
    expect(tip()?.textContent).toContain("wird die andere überschrieben");
    await sign.trigger("mouseleave");
    await nextTick();
    expect(tip()).toBeNull();
  });
});
