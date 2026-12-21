import type { ImportRecord } from "#src/modules/import-export/imports/CampaignImports";
import { EXAMPLE_ADVENTURE } from "#src/modules/import-export/imports/exampleAdventure";

const COVER = { mediaId: "bild-1", role: "COVER", visibility: "WITH_ASSET", crop: null };
const MAP = { mediaId: "bild-1", role: "MAP", visibility: "WITH_ASSET", crop: null };
const TRACK = { mediaId: "klang-1", role: "TRACK", visibility: "GM_ONLY" };

/** Pictures of the adventure's places, by the place's id. */
const LOCATION_MEDIA: Record<string, unknown[]> = { "ort-silberhafen": [COVER], "ort-nebelkueste": [MAP] };

/**
 * The example adventure as a whole campaign, with every data file an import of a campaign reads:
 * a storyline with acts, routes, ways and scenes and where they lie on the canvas, rule content of
 * its own, music, a character, sessions and what happened so far. The import guide shows it; a test
 * imports it whole, so it stays valid and complete.
 */
export const EXAMPLE_CAMPAIGN: { manifest: { campaign: ImportRecord }; files: Record<string, ImportRecord[]> } = {
  manifest: {
    campaign: {
      name: "Das Schweigen des Leuchtturms",
      description: "Eine kleine Beispielkampagne an der Nebelküste.",
      ruleset: { code: "dnd5e-2024", editionYear: 2024 },
    },
  },
  files: {
    ...EXAMPLE_ADVENTURE.files,
    locations: (EXAMPLE_ADVENTURE.files.locations ?? []).map((record) => {
      const media = LOCATION_MEDIA[String(record.id)];

      return media ? { ...record, media } : record;
    }),
    "media-files": [
      { id: "bild-1", file: "media/bild-1.png", mimeType: "image/png", title: null, altText: "Beispielbild" },
      { id: "klang-1", file: "media/klang-1.wav", mimeType: "audio/wav", title: "Beispielklang", altText: null, durationSeconds: 1 },
    ],
    settings: [
      {
        tableRules: { houseRules: "Tränke kosten eine Bonusaktion.", lines: ["Gewalt gegen Kinder"], veils: ["Folter"], safetyTools: ["X_CARD"], notes: "" },
        playerRights: { shareNotes: true, changeHitPoints: true, manageInventory: true },
        units: { distance: "METRES", weight: "KILOGRAMS" },
        contentFilter: { language: "de" },
        reputation: { enabled: true, sharePercent: 25 },
        party: { size: 4, level: 2 },
        progression: { mode: "XP", rollHitPoints: false },
        gameTable: { view: "BOOK" },
      },
    ],
    features: [
      {
        id: "merkmal-wachsamkeit",
        asset: { title: "Wachsamkeit", summary: "Du wirst nicht überrascht", status: "ACTIVE" },
        tags: [],
        code: "wachsamkeit",
        featureType: "PASSIVE",
        description: "Solange du bei Bewusstsein bist, kannst du nicht überrascht werden.",
      },
      {
        id: "merkmal-nebelblick",
        asset: { title: "Nebelblick", summary: "Du siehst durch Nebel", status: "ACTIVE" },
        tags: [],
        code: "nebelblick",
        featureType: "PASSIVE",
        description: "Nebel verschleiert deine Sicht nicht.",
      },
    ],
    classes: [
      {
        id: "klasse-waechter",
        asset: { title: "Wächter", summary: "Schützt die Gruppe", status: "ACTIVE" },
        tags: [],
        code: "waechter",
        hitDie: "D10",
        firstLevelHitPoints: 10,
        fixedHitPointsPerLevel: 6,
        subclassSelectionLevel: 3,
        primaryAbilities: { combinationMode: "ALL", abilities: ["con"] },
        maximumLevel: 3,
        levels: [
          { level: 1, featureGrants: [{ key: "wachsamkeit", featureAssetId: "merkmal-wachsamkeit", grantOperation: "GRANT", displayOrder: 0 }] },
          { level: 2, featureGrants: [] },
          { level: 3, featureGrants: [] },
        ],
        choices: [
          {
            key: "subclass",
            level: 3,
            choiceType: "SUBCLASS",
            minimumSelections: 1,
            maximumSelections: 1,
            optionFilter: { assetTypes: ["SUBCLASS"] },
            displayOrder: 0,
          },
        ],
      },
    ],
    subclasses: [
      {
        id: "unterklasse-wacht",
        asset: { title: "Pfad der Wacht", summary: "Steht zwischen Gefahr und Gruppe", status: "ACTIVE" },
        tags: [],
        code: "pfad-der-wacht",
        classId: "klasse-waechter",
      },
    ],
    species: [
      {
        id: "spezies-flusselfen",
        asset: { title: "Flusselfen", summary: "Leben an den Ufern", status: "ACTIVE" },
        tags: [],
        code: "flusselfen",
        creatureType: "HUMANOID",
        lifespanMode: "RULESET_DEFAULT",
        sizeOptions: [{ size: "MEDIUM", isDefault: true }],
        movementModes: [{ mode: "WALK", distanceFeet: 30, isBase: true }],
        variantGroups: [{ code: "herkunft", name: "Herkunft", required: true, minimumSelections: 1, maximumSelections: 1, displayOrder: 0 }],
      },
    ],
    "species-variants": [
      {
        id: "variante-nebelufer",
        asset: { title: "Nebelufer", summary: "Von der Nebelküste", status: "ACTIVE" },
        tags: [],
        code: "nebelufer",
        speciesId: "spezies-flusselfen",
        variantGroupCode: "herkunft",
        featureGrants: [{ key: "nebelblick", featureAssetId: "merkmal-nebelblick" }],
      },
    ],
    sounds: [
      {
        id: "sound-nebelhorn",
        asset: { title: "Nebelhorn", summary: null, status: "ACTIVE" },
        tags: [],
        kind: "AMBIENCE",
        volume: 60,
        loop: true,
        media: [TRACK],
      },
    ],
    playlists: [
      { id: "playlist-kueste", asset: { title: "An der Küste", summary: null, status: "ACTIVE" }, tags: [], mood: "MYSTERY", media: [TRACK] },
    ],
    flags: [
      { id: "merker-tunnel", name: "Tunnel entdeckt", description: "Die Gruppe kennt den Schmugglertunnel.", isSet: false },
      { id: "merker-silas", name: "Silas verschont", description: null, isSet: false },
    ],
    storylines: [
      {
        id: "storyline-leuchtturm",
        asset: { title: "Das Schweigen des Leuchtturms", summary: "Wer hat das Licht gelöscht?", status: "ACTIVE" },
        tags: [],
        structure: "BRANCHING",
        state: "RUNNING",
        description: "Die Gruppe folgt der Spur des erloschenen Lichts bis zum Nebelbund.",
        gmNotes: "Silas ist kein Mörder: Er hat Schulden beim Nebelbund.",
        acts: [
          { key: "akt-1", title: "Das dunkle Licht", summary: "Vom Hafen zum Leuchtturm" },
          { key: "akt-2", title: "Unter dem Turm", summary: "Der Keller und seine Folgen" },
        ],
        routes: [
          { key: "gnade", name: "Gnade", color: "GREEN", description: "Silas wird zum Verbündeten" },
          { key: "haerte", name: "Härte", color: "BURGUNDY", description: null },
        ],
        connections: [
          {
            key: "zum-turm",
            fromSectionId: "szene-taverne",
            toSectionId: "szene-turm",
            outcomeKeys: ["auftrag"],
            note: "Der Weg dauert anderthalb Stunden",
            condition: null,
            routeKey: null,
          },
          { key: "in-den-keller", fromSectionId: "szene-turm", toSectionId: "szene-keller", outcomeKeys: [], note: null, condition: null, routeKey: null },
          {
            key: "verschont",
            fromSectionId: "szene-keller",
            toSectionId: "ende-licht",
            outcomeKeys: ["verhandelt"],
            note: null,
            condition: {
              type: "ANY",
              conditions: [
                { type: "FLAG", flagId: "merker-silas" },
                { type: "NOT", condition: { type: "QUEST_STATE", questAssetId: "quest-licht", states: ["FAILED"] } },
              ],
            },
            routeKey: "gnade",
          },
          {
            key: "geflohen",
            fromSectionId: "szene-keller",
            toSectionId: "ende-dunkel",
            outcomeKeys: ["geflohen"],
            note: null,
            condition: null,
            routeKey: "haerte",
          },
        ],
        playlistAssetId: "playlist-kueste",
      },
      {
        id: "storyline-nebelbund",
        asset: { title: "Die Jagd auf den Nebelbund", summary: "Was nach dem Leuchtturm kommt", status: "DRAFT" },
        tags: [],
        structure: "LINEAR",
        state: "PLANNED",
        description: "",
        acts: [],
        routes: [],
        connections: [],
        playlistAssetId: null,
      },
    ],
    "storyline-sections": [
      {
        id: "szene-taverne",
        asset: { title: "Gerüchte im Silbernen Anker", summary: "Hauptmann Varn sucht Hilfe", status: "ACTIVE" },
        tags: [],
        storylineId: "storyline-leuchtturm",
        kind: "START",
        actKey: "akt-1",
        locationAssetId: "ort-taverne",
        readAloud: "Draußen zieht der Nebel durch die Gassen. Am Kamin wird es still, als der Hauptmann eintritt.",
        description: "Edric Varn bietet der Gruppe den Auftrag an.",
        gmNotes: null,
        outcomes: [
          { key: "auftrag", label: "Auftrag angenommen" },
          { key: "abgelehnt", label: "Abgelehnt" },
        ],
        steps: [
          {
            key: "gespraech",
            title: "Das Angebot des Hauptmanns",
            type: "CONVERSATION",
            durationMinutes: 20,
            description: "Er zahlt 50 Goldmünzen.",
            locationAssetId: "ort-taverne",
            npcAssetId: "person-edric",
            encounterAssetId: null,
          },
        ],
        effects: [{ key: "quest", type: "QUEST_STATE", outcomeKey: "auftrag", note: null, questAssetId: "quest-licht", state: "ACCEPTED" }],
        variants: [
          {
            key: "nach-dem-tunnel",
            label: "Die Gruppe kennt den Tunnel",
            condition: { type: "FLAG", flagId: "merker-tunnel" },
            readAloud: "Der Hauptmann winkt euch ungeduldig in eine Ecke.",
            description: null,
            gmNotes: null,
            steps: null,
          },
        ],
        ambienceAssetIds: ["sound-nebelhorn"],
      },
      {
        id: "szene-turm",
        asset: { title: "Der dunkle Turm", summary: "Die Tür steht offen", status: "ACTIVE" },
        tags: [],
        storylineId: "storyline-leuchtturm",
        kind: "SCENE",
        actKey: "akt-1",
        locationAssetId: "ort-leuchtturm",
        description: "Im Erdgeschoss verrät frischer Schlamm die verborgene Falltür.",
        outcomes: [],
        steps: [
          {
            key: "spuren",
            title: "Spuren im Erdgeschoss",
            type: "EXPLORATION",
            durationMinutes: 30,
            description: "",
            locationAssetId: null,
            npcAssetId: null,
            encounterAssetId: null,
          },
        ],
        effects: [{ key: "scherbe", type: "ITEM", outcomeKey: null, note: "Liegt auf der Treppe", itemAssetId: "gegenstand-scherbe", quantity: 1 }],
      },
      {
        id: "szene-keller",
        asset: { title: "Silas im Keller", summary: "Der Lampenwärter ist in die Enge getrieben", status: "ACTIVE" },
        tags: [],
        storylineId: "storyline-leuchtturm",
        kind: "SCENE",
        actKey: "akt-2",
        locationAssetId: "ort-leuchtturm-keller",
        description: "Silas greift an, lässt aber mit sich reden.",
        outcomes: [
          { key: "verhandelt", label: "Mit Silas verhandelt" },
          { key: "geflohen", label: "Silas entkommt" },
        ],
        steps: [
          {
            key: "kampf",
            title: "Der Hinterhalt",
            type: "COMBAT",
            durationMinutes: 45,
            description: "",
            locationAssetId: "ort-leuchtturm-keller",
            npcAssetId: "person-silas",
            encounterAssetId: "encounter-keller",
          },
        ],
        effects: [
          { key: "silas", type: "FLAG", outcomeKey: "verhandelt", note: null, flagId: "merker-silas", set: true },
          { key: "ruf", type: "REPUTATION", outcomeKey: "geflohen", note: null, subjectAssetId: "fraktion-nebelbund", delta: 5 },
        ],
        playlistAssetId: "playlist-kueste",
      },
      {
        id: "szene-tunnel",
        asset: { title: "Der Schmugglertunnel", summary: "Ein Weg zur Bucht", status: "ACTIVE" },
        tags: [],
        storylineId: "storyline-leuchtturm",
        kind: "SIDE",
        actKey: "akt-2",
        locationAssetId: "ort-leuchtturm-keller",
        description: "Hinter den Fässern beginnt ein feuchter Gang.",
        outcomes: [{ key: "entdeckt", label: "Tunnel entdeckt" }],
        effects: [{ key: "tunnel", type: "FLAG", outcomeKey: "entdeckt", note: null, flagId: "merker-tunnel", set: true }],
        entryCondition: {
          type: "ALL",
          conditions: [
            { type: "SECTION_PLAYED", sectionId: "szene-turm" },
            { type: "NOT", condition: { type: "REPUTATION_TIER", subjectAssetId: "fraktion-nebelbund", minTier: "RESPECTED" } },
          ],
        },
        repeatable: false,
      },
      {
        id: "ende-licht",
        asset: { title: "Das Licht brennt wieder", summary: null, status: "ACTIVE" },
        tags: [],
        storylineId: "storyline-leuchtturm",
        kind: "END",
        endKind: "GOOD",
        actKey: "akt-2",
        epilogue: "Zum ersten Mal seit Wochen findet ein Schiff sicher in den Hafen.",
        effects: [{ key: "quest", type: "QUEST_STATE", outcomeKey: null, note: null, questAssetId: "quest-licht", state: "COMPLETED" }],
        nextStorylineAssetId: "storyline-nebelbund",
      },
      {
        id: "ende-dunkel",
        asset: { title: "Der Turm bleibt dunkel", summary: null, status: "ACTIVE" },
        tags: [],
        storylineId: "storyline-leuchtturm",
        kind: "END",
        endKind: "BAD",
        actKey: "akt-2",
        epilogue: "Im Nebel legt ein Schiff ohne Lichter ab.",
      },
      {
        id: "szene-jagd",
        asset: { title: "Eine Spur im Hafenviertel", summary: null, status: "ACTIVE" },
        tags: [],
        storylineId: "storyline-nebelbund",
        kind: "START",
        locationAssetId: "ort-hafenviertel",
        description: "",
      },
    ],
    notes: [
      {
        id: "notiz-geruecht",
        asset: { title: "Gerüchte im Hafen", summary: null, status: "ACTIVE" },
        tags: [],
        content: "Man spricht von einem Schiff ohne Besatzung.",
        category: "LORE",
        visibility: "ALL",
        pinned: true,
      },
    ],
    characters: [
      {
        id: "charakter-mira",
        asset: { title: "Mira Sturmfeder", summary: "Eine wachsame Kundschafterin", status: "ACTIVE" },
        tags: [],
        abilities: { str: 10, dex: 14, con: 15, int: 8, wis: 13, cha: 12 },
        abilityMethod: "STANDARD_ARRAY",
        species: { speciesAssetId: "spezies-flusselfen", variantAssetIds: ["variante-nebelufer"], size: "MEDIUM" },
        background: { backgroundAssetId: "hintergrund-leuchtturmwaerter", abilityAllocations: { con: 2, wis: 1 } },
        classes: [{ key: "waechter", classAssetId: "klasse-waechter", level: 1 }],
        feats: [],
        experience: 150,
        backstory: "Ihr Vater war der Lampenwärter vor Silas.",
      },
    ],
    "character-states": [
      {
        characterId: "charakter-mira",
        state: { hitPointLoss: 3, tempHitPoints: 0, conditions: [], exhaustion: 0, inspiration: true, coins: { GP: 12, SP: 5 } },
      },
    ],
    "item-instances": [
      { itemAssetId: "gegenstand-scherbe", quantity: 2, ownerType: "ACTOR", ownerAssetId: "charakter-mira", condition: "PRISTINE", quickAccess: "Gürtel", notes: null },
      { itemAssetId: "gegenstand-laterne", quantity: 1, ownerType: "LOCATION", ownerAssetId: "ort-leuchtturm", currentCharges: 2 },
    ],
    sessions: [
      {
        id: "session-1",
        asset: { title: "Nebel über Silberhafen", summary: null },
        tags: [],
        startsAt: "2026-01-10T18:00:00.000Z",
        endsAt: "2026-01-10T22:00:00.000Z",
        mode: "IN_PERSON",
        place: "Bei Mara",
        agenda: "- Auftrag des Hauptmanns\n- Weg zum Leuchtturm",
        startSectionAssetId: "szene-taverne",
        preparedAssetIds: ["ort-taverne", "person-edric", "quest-licht"],
        state: "PLAYED",
        playedMinutes: 210,
        recap: "Die Gruppe nimmt den Auftrag an und erreicht den Turm.",
        protocol: "",
        protocolShared: true,
      },
    ],
    "reputation-accounts": [{ id: "ruf-nebelbund", subjectAssetId: "fraktion-nebelbund" }],
    "reputation-entries": [
      {
        id: "ruf-nebelbund-1",
        accountId: "ruf-nebelbund",
        sequence: 1,
        delta: -10,
        pointsAfter: -10,
        source: "MANUAL",
        note: "Die Gruppe hat einen Schmuggler verraten",
        reversesEntryId: null,
        causedByEntryId: null,
        sourceAssetId: null,
      },
    ],
    "chronicle-entries": [
      {
        sessionId: "session-1",
        kind: "STORY",
        occurredAt: "2026-01-10T20:30:00.000Z",
        text: "Die Gruppe findet die zerbrochene Laterne.",
        subjectAssetId: "ort-leuchtturm",
        visibility: "PLAYERS",
        openThread: true,
        resolvedAt: null,
      },
    ],
    "game-table-visits": [
      { sequence: 1, sessionId: "session-1", sectionId: "szene-taverne", outcomeKey: null, doneStepKeys: [], offPlan: false, enteredAt: "2026-01-10T18:10:00.000Z", leftAt: "2026-01-10T19:30:00.000Z" },
      { sequence: 2, sessionId: "session-1", sectionId: "szene-turm", outcomeKey: null, doneStepKeys: [], offPlan: false, enteredAt: "2026-01-10T19:30:00.000Z", leftAt: null },
    ],
    "game-table-arrivals": [
      { sequence: 1, sessionId: "session-1", characterAssetId: "charakter-mira", locationAssetId: "ort-leuchtturm", arrivedAt: "2026-01-10T19:30:00.000Z" },
    ],
    "asset-links": [
      { sourceAssetId: "person-silas", targetAssetId: "fraktion-nebelbund", relationType: "MEMBER_OF", label: "Lampenwärter", sortOrder: 0, metadata: { role: "MEMBER" } },
      { sourceAssetId: "person-edric", targetAssetId: "person-silas", relationType: "NPC_RELATIONSHIP", label: null, sortOrder: 0, metadata: { kind: "DISTRUSTS" } },
      { sourceAssetId: "notiz-geruecht", targetAssetId: "ort-hafenviertel", relationType: "RELATED_TO", label: null, sortOrder: 0, metadata: {} },
    ],
    "location-positions": [
      { locationId: "ort-silberhafen", view: "ATLAS", x: 0.3, y: 0.6 },
      { locationId: "ort-leuchtturm", view: "ATLAS", x: 0.75, y: 0.25 },
      { locationId: "ort-silberhafen", view: "BOARD", x: 0.3, y: 0.5 },
      { locationId: "ort-leuchtturm", view: "BOARD", x: 0.7, y: 0.5 },
    ],
    "location-markers": [
      {
        locationId: "ort-nebelkueste",
        number: 1,
        label: "Die Schmugglerbucht",
        x: 0.8,
        y: 0.35,
        targetAssetId: "ort-leuchtturm-keller",
        gmNote: "Hier endet der Tunnel.",
        showLabel: true,
        visibility: "GM_ONLY",
      },
    ],
    "storyline-section-positions": [
      { sectionId: "szene-taverne", view: "BOARD", x: 0, y: 0 },
      { sectionId: "szene-turm", view: "BOARD", x: 360, y: 0 },
      { sectionId: "szene-keller", view: "BOARD", x: 780, y: 0 },
      { sectionId: "ende-licht", view: "BOARD", x: 1140, y: 0 },
      { sectionId: "ende-dunkel", view: "BOARD", x: 1140, y: 276 },
      { sectionId: "szene-tunnel", view: "BOARD", x: 780, y: 588 },
      { sectionId: "szene-taverne", view: "FOCUS", x: 0, y: 0 },
      { sectionId: "szene-turm", view: "FOCUS", x: 420, y: 0 },
    ],
  },
};
