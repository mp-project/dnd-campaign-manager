import { useMutation, useQueryClient } from "@tanstack/vue-query";
import type { Ref } from "vue";

import { errorMessageKey } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { freeKey } from "@/core/ui/formRows";
import { useVersionedForm } from "@/core/ui/versionedForm";

import {
  createStoryline,
  type CreateStorylineBody,
  type Storyline,
  type StorylineSectionSummary,
  type StorylineState,
  type StorylineStructure,
  updateStoryline,
  type UpdateStorylineBody,
} from "./api";
import type { StorylineCondition } from "./conditions";
import { isMusicField, musicIssueKey } from "@/modules/audio/musicFields";

import { apiIssuesOf, type Issue, LIMITS, RULE_CODES, same, tooLong, tooMany, trimmed, useFieldErrors } from "./editorShared";
import { editableStorylineQuery } from "./queries";

type ActRow = { key: string; title: string; summary: string };
export type RouteColor = Storyline["routes"][number]["color"];
/** A story path through the storyline; ways are marked with one. */
export type RouteRow = { key: string; name: string; color: RouteColor; description: string };
/** The route colours in the order a new route takes the next unused one (`STORYLINE_ROUTE_COLORS`). */
export const ROUTE_COLORS: readonly RouteColor[] = ["BURGUNDY", "BLUE", "GREEN", "GOLD", "VIOLET", "SAND", "ROSE", "TEAL"];
/**
 * One way in the form; no outcome chosen: taken at every outcome of the scene it starts from. Its
 * condition comes from the condition editor and is sent as it is (the API takes the connections
 * whole and would drop what isn't sent).
 */
export type ConnectionRow = {
  key: string;
  fromSectionId: string | null;
  toSectionId: string | null;
  outcomeKeys: string[];
  note: string;
  condition: StorylineCondition | null;
  routeKey: string | null;
};

export type StorylineForm = {
  name: string;
  summary: string;
  status: "DRAFT" | "ACTIVE";
  structure: StorylineStructure;
  state: StorylineState;
  acts: ActRow[];
  routes: RouteRow[];
  connections: ConnectionRow[];
  description: string;
  gmNotes: string;
  /** The playlist its scenes play unless they name their own. */
  playlistAssetId: string | null;
};

function storylineFormOf(storyline: Storyline): StorylineForm {
  return {
    name: storyline.name,
    summary: storyline.summary ?? "",
    status: storyline.status === "DRAFT" ? "DRAFT" : "ACTIVE",
    structure: storyline.structure,
    state: storyline.state,
    acts: storyline.acts.map((act) => ({ key: act.key, title: act.title, summary: act.summary ?? "" })),
    routes: storyline.routes.map((route) => ({ key: route.key, name: route.name, color: route.color, description: route.description ?? "" })),
    connections: storyline.connections.map((connection) => ({
      key: connection.key,
      fromSectionId: connection.fromSectionId,
      toSectionId: connection.toSectionId,
      outcomeKeys: [...connection.outcomeKeys],
      note: connection.note ?? "",
      condition: connection.condition,
      routeKey: connection.routeKey,
    })),
    description: storyline.description,
    gmNotes: storyline.gmNotes ?? "",
    playlistAssetId: storyline.playlistAssetId,
  };
}

/** A new storyline: a branching draft, planned (its game state is set once it exists), without acts. */
function blankStorylineForm(): StorylineForm {
  return {
    name: "",
    summary: "",
    status: "DRAFT",
    structure: "BRANCHING",
    state: "PLANNED",
    acts: [],
    routes: [],
    connections: [],
    description: "",
    gmNotes: "",
    playlistAssetId: null,
  };
}

export const blankAct = (rows: readonly { key: string }[]): ActRow => ({ key: freeKey("act", rows), title: "", summary: "" });
/** A new route takes the first colour no other route has (else the first). */
export const blankRoute = (rows: readonly RouteRow[]): RouteRow => ({
  key: freeKey("route", rows),
  name: "",
  color: ROUTE_COLORS.find((color) => !rows.some((row) => row.color === color)) ?? ROUTE_COLORS[0]!,
  description: "",
});
export const blankConnection = (rows: readonly { key: string }[], fromSectionId: string | null = null): ConnectionRow => ({
  key: freeKey("way", rows),
  fromSectionId,
  toSectionId: null,
  outcomeKeys: [],
  note: "",
  condition: null,
  routeKey: null,
});

function valuesOf(form: StorylineForm) {
  return {
    name: form.name.trim(),
    summary: trimmed(form.summary),
    status: form.status,
    structure: form.structure,
    state: form.state,
    acts: form.acts.map((act) => ({ key: act.key, title: act.title.trim(), summary: trimmed(act.summary) })),
    routes: form.routes.map((route) => ({ key: route.key, name: route.name.trim(), color: route.color, description: trimmed(route.description) })),
    connections: form.connections.map((connection) => ({
      key: connection.key,
      fromSectionId: connection.fromSectionId ?? "",
      toSectionId: connection.toSectionId ?? "",
      outcomeKeys: connection.outcomeKeys,
      note: trimmed(connection.note),
      condition: connection.condition,
      routeKey: connection.routeKey,
    })),
    description: form.description,
    gmNotes: trimmed(form.gmNotes),
    playlistAssetId: form.playlistAssetId,
  };
}
type Values = ReturnType<typeof valuesOf>;

/** A create request: no connections yet (there are no scenes), empty optional values left out. */
function createBodyOf(form: StorylineForm): CreateStorylineBody {
  return Object.fromEntries(Object.entries(valuesOf(form)).filter(([key, value]) => key !== "connections" && value !== null)) as unknown as CreateStorylineBody;
}

/** The fields an update sends: those whose value differs from what the form started from. */
function changesOf(form: StorylineForm, base: StorylineForm): Partial<Values> {
  const next = valuesOf(form);
  const before = valuesOf(base);
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, before[key as keyof Values])));
}

export type StorylineEditorSection = "basics" | "acts" | "routes" | "connections" | "texts" | "music";
export function storylineSectionOf(path: string): StorylineEditorSection {
  const [first] = path.split(".");
  if (first === "acts") return "acts";
  if (first === "routes") return "routes";
  if (first === "connections") return "connections";
  if (first === "description" || first === "gmNotes") return "texts";
  if (first === "playlistAssetId") return "music";
  return "basics";
}

/** The active scenes of the storyline (only they take part in connections). */
export const activeSections = (sections: readonly StorylineSectionSummary[]) => sections.filter((section) => section.status !== "ARCHIVED");

/** The API's rules for a storyline, as issues by field path (`storylines.editor.errors.<key>`). */
export function checkStoryline(form: StorylineForm, sections: readonly StorylineSectionSummary[]): Map<string, Issue> {
  const issues = new Map<string, Issue>();
  const set = (path: string, issue: Issue | null) => {
    if (issue && !issues.has(path)) issues.set(path, issue);
  };
  const values = valuesOf(form);
  const active = activeSections(sections);
  const byId = new Map(sections.map((section) => [section.id, section]));

  set("name", values.name ? tooLong(values.name, LIMITS.name) : { key: "nameRequired" });
  set("summary", tooLong(values.summary, LIMITS.summary));

  set("acts", tooMany(form.acts, LIMITS.acts));
  for (const act of form.acts) {
    const title = act.title.trim();
    set(`acts.${act.key}.title`, title ? tooLong(title, LIMITS.actTitle) : { key: "required" });
    set(`acts.${act.key}.summary`, tooLong(act.summary.trim(), LIMITS.actSummary));
  }
  const actKeys = new Set(form.acts.map((act) => act.key));
  if (active.some((section) => section.actKey && !actKeys.has(section.actKey))) set("acts", { key: "ACT_MISSING" });

  set("routes", tooMany(form.routes, LIMITS.routes));
  for (const route of form.routes) {
    const name = route.name.trim();
    set(`routes.${route.key}.name`, name ? tooLong(name, LIMITS.routeName) : { key: "required" });
    set(`routes.${route.key}.description`, tooLong(route.description.trim(), LIMITS.routeDescription));
  }
  const routeKeys = new Set(form.routes.map((route) => route.key));

  set("connections", tooMany(form.connections, LIMITS.connections));
  const pairs = new Set<string>();
  const outgoing = new Map<string, number>();
  for (const connection of form.connections) {
    const at = `connections.${connection.key}`;
    const from = connection.fromSectionId ? byId.get(connection.fromSectionId) : undefined;
    set(`${at}.from`, connection.fromSectionId ? null : { key: "required" });
    set(`${at}.to`, connection.toSectionId ? null : { key: "required" });
    if (from?.kind === "END") set(`${at}.from`, { key: "CONNECTION_FROM_END" });
    if (connection.fromSectionId && connection.fromSectionId === connection.toSectionId) set(`${at}.to`, { key: "selfConnection" });
    if (connection.fromSectionId && connection.toSectionId) {
      const pair = `${connection.fromSectionId}>${connection.toSectionId}`;
      if (pairs.has(pair)) set(`${at}.to`, { key: "duplicateConnection" });
      pairs.add(pair);
      outgoing.set(connection.fromSectionId, (outgoing.get(connection.fromSectionId) ?? 0) + 1);
      if (form.structure === "LINEAR" && (outgoing.get(connection.fromSectionId) ?? 0) > 1) set(`${at}.from`, { key: "LINEAR_CONNECTIONS" });
    }
    if (connection.routeKey && !routeKeys.has(connection.routeKey)) set(`${at}.route`, { key: "ROUTE_MISSING" });
    set(`${at}.note`, tooLong(connection.note.trim(), LIMITS.connectionNote));
  }
  if (form.structure === "LINEAR" && active.some((section) => section.kind !== "END" && section.outcomes.length > 1)) {
    set("structure", { key: "LINEAR_OUTCOMES" });
  }

  set("description", tooLong(values.description, LIMITS.description));
  set("gmNotes", tooLong(values.gmNotes, LIMITS.gmNotes));
  return issues;
}

/** The value a field path stands for, to tell when it changed (a row's whole value for its fields). */
function valueAt(form: StorylineForm, path: string): unknown {
  const [first, second] = path.split(".");
  if (first === "acts" || first === "routes" || first === "connections") return second ? form[first].find((row) => row.key === second) : form[first];
  if (first === "structure") return [form.structure, form.connections];
  return (form as Record<string, unknown>)[first ?? ""];
}

/** A path of the API (indexes into lists) as a field path of the form (row keys). */
function formPathOf(path: readonly string[], form: StorylineForm, connectionKey?: string): string | null {
  const [first, second, third] = path;
  if (first === "connections") {
    const key = connectionKey ?? (second === undefined ? undefined : form.connections[Number(second)]?.key);
    if (!key) return "connections";
    const field = { toSectionId: "to", outcomeKeys: "outcomes", note: "note", routeKey: "route" }[third ?? ""] ?? "from";
    return `connections.${key}.${field}`;
  }
  if (first === "routes") {
    const key = second === undefined ? undefined : form.routes[Number(second)]?.key;
    return key ? `routes.${key}.${third === "description" ? "description" : "name"}` : "routes";
  }
  if (first === "acts") {
    const key = second === undefined ? undefined : form.acts[Number(second)]?.key;
    return key ? `acts.${key}.${third === "summary" ? "summary" : "title"}` : "acts";
  }
  if (first === "name" || first === "summary" || first === "structure" || first === "description" || first === "gmNotes" || first === "playlistAssetId") return first;
  // A rule about a scene (a second start, outcomes) is about the structure as a whole here.
  if (first === "kind") return "structure";
  return null;
}

/**
 * The editing of one storyline in the drawer: basics, acts, routes, connections between its scenes
 * and its texts. Creates (without connections: there are no scenes yet) or sends only the changed fields with
 * both versions; acts, routes and connections go whole.
 */
export function useStorylineEditing(options: { campaignId: Ref<string | null>; storyline: Ref<Storyline | null>; key: () => unknown }) {
  const { t } = useAppI18n();
  const queryClient = useQueryClient();
  const createMutation = useMutation({ mutationFn: (args: Parameters<typeof createStoryline>) => createStoryline(...args) });
  const updateMutation = useMutation({ mutationFn: (args: Parameters<typeof updateStoryline>) => updateStoryline(...args) });

  const editing = useVersionedForm<StorylineForm>({
    stored: () => (options.storyline.value ? storylineFormOf(options.storyline.value) : null),
    blank: blankStorylineForm,
    key: options.key,
    same,
  });
  const form = editing.form as StorylineForm;
  const fieldErrors = useFieldErrors((path) => valueAt(form, path), () => form);

  function reset(): void {
    editing.discard();
    fieldErrors.clear();
  }

  function check(): boolean {
    fieldErrors.clear();
    for (const [path, issue] of checkStoryline(form, options.storyline.value?.sections ?? [])) {
      // i18n-dynamic: storylines.editor.errors.*
      fieldErrors.mark(path, t(`storylines.editor.errors.${issue.key}` as never, issue.params ?? {}));
    }
    return Object.keys(fieldErrors.errors).length === 0;
  }

  /** Marks the fields the API names, else says it in general. */
  function messageOf(error: unknown): string {
    let named = false;
    for (const issue of apiIssuesOf(error)) {
      const field = formPathOf(issue.path, form, issue.connectionKey);
      if (!field) continue;
      const known = (RULE_CODES as readonly string[]).includes(issue.code);
      // i18n-dynamic: storylines.editor.errors.*
      fieldErrors.mark(
        field,
        isMusicField(field) ? t(musicIssueKey(issue.code)) : known ? t(`storylines.editor.errors.${issue.code}` as never) : t("storylines.editor.errors.rule"),
      );
      named = true;
    }
    return named ? t("storylines.editor.errors.refused") : t(errorMessageKey(error));
  }

  /** Saves and returns the stored storyline, or null when nothing was sent or the API refused it. */
  async function save(): Promise<Storyline | null> {
    const campaignId = options.campaignId.value;
    editing.saved.value = false;
    editing.failure.value = "";
    if (!campaignId || !check()) return null;

    const current = options.storyline.value;
    const changes = current ? changesOf(form, editing.base()) : null;
    const stored = await editing.submit(
      async () => {
        if (!current) return (await createMutation.mutateAsync([campaignId, createBodyOf(form)])) as Storyline;
        if (!changes || Object.keys(changes).length === 0) return current;
        return (await updateMutation.mutateAsync([
          campaignId,
          current.id,
          { ...changes, expectedVersion: current.version, expectedAssetVersion: current.assetVersion } as UpdateStorylineBody,
        ])) as unknown as Storyline;
      },
      {
        messageOf,
        reload: async () => {
          if (current) await queryClient.invalidateQueries({ queryKey: editableStorylineQuery(campaignId, current.id).queryKey });
        },
      },
    );
    if (!stored) return null;
    queryClient.setQueryData(editableStorylineQuery(campaignId, stored.id).queryKey, stored);
    await queryClient.invalidateQueries({ queryKey: campaignKey(campaignId, "storylines") });
    return stored;
  }

  return {
    form,
    errors: fieldErrors.errors,
    failure: editing.failure,
    conflict: editing.conflict,
    asked: editing.asked,
    busy: editing.busy,
    unsaved: editing.unsaved,
    keep: editing.keep,
    reset,
    save,
  };
}
