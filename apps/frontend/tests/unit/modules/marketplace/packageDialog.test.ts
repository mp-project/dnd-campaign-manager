import { flushPromises } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";

import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";

import { meKey } from "@/core/api/queryClient";
import PackageDialog from "@/modules/marketplace/components/PackageDialog.vue";
import { marketplacePackageQuery } from "@/modules/marketplace/queries";

import { mountWithApp } from "../../helpers/mount";
import { chooseOption } from "../../helpers/select";

const part = (file: string, names: string[]) => ({ file, count: names.length + 5, names, entries: [] });
const ENTRY = {
  id: "p1", kind: "CONTENT", visibility: "PUBLIC", title: "Grundregeln", summary: "Alles", language: "de", official: true, own: false, reported: false, adopted: false,
  tags: [], translations: {}, pictures: [], cover: null, usedIn: [], adoptionCount: 0, author: { displayName: "Questaria" }, versions: [], descriptionHtml: null,
  version: { label: "1.0", approvedAt: "2026-12-01T10:00:00.000Z", sizeBytes: 10, editionYear: 2024, licenses: [], contents: [part("spells", ["Feuerball", "Schild"]), part("items", ["Langschwert"])] },
};

afterEach(() => {
  document.body.innerHTML = "";
});

it("lists the contents of one kind at a time, chosen by the select or a tile", async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queryClient.setQueryData(marketplacePackageQuery("p1").queryKey, ENTRY as never);
  queryClient.setQueryData(meKey("campaigns"), { data: [] });
  const { wrapper } = await mountWithApp(PackageDialog, { props: { modelValue: true, packageId: "p1" }, global: { plugins: [[VueQueryPlugin, { queryClient }]] } });
  await flushPromises();
  const listed = () => [...document.body.querySelectorAll(".entry")].map((entry) => entry.textContent?.trim());

  expect(listed()).toEqual(["Feuerball", "Schild"]);
  await chooseOption(document.body.querySelector("[role=combobox]")!, "items");
  expect(listed()).toEqual(["Langschwert"]);
  expect(document.body.textContent).toContain("und 5 weitere");
  document.body.querySelector<HTMLElement>(".tile")!.click();
  await flushPromises();
  expect(listed()).toEqual(["Feuerball", "Schild"]);
  wrapper.unmount();
});
