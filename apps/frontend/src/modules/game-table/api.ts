import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

/** The whole table; every change answers with it again. */
export type GameTable = ApiData<"getGameTable">;
export type TableSession = NonNullable<GameTable["session"]>;
export type TableScene = NonNullable<GameTable["scene"]>;
export type TableVisit = GameTable["visits"][number];
export type TableCharacter = GameTable["characters"][number];
export type ConditionCheck = TableScene["ways"][number]["check"];

type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
type StartBody = BodyOf<"startGameTable">;
export type SceneChange = BodyOf<"changeGameTableScene">;
export type VisitChange = BodyOf<"updateGameTableVisit">;

export function getGameTable(campaignId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/game-table", { params: { path: { campaignId } } }));
}

/** The table with what its first page shows (session, scene, storyline, flags), for opening it. */
export function getGameTableOpening(campaignId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/game-table/opening", { params: { path: { campaignId } } }));
}

export function startGameTable(campaignId: string, body: StartBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/game-table/start", { params: { path: { campaignId } }, body }));
}

/** Takes the start back: the session is planned again as before. */
export function withdrawStart(campaignId: string) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/game-table/withdraw-start", { params: { path: { campaignId } } }));
}

export function pauseGameTable(campaignId: string, paused: boolean) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/game-table/pause", { params: { path: { campaignId } }, body: { paused } }));
}

export function changePresent(campaignId: string, presentUserIds: string[]) {
  return unwrap(
    api.PUT("/api/v1/campaigns/{campaignId}/game-table/present", { params: { path: { campaignId } }, body: { presentUserIds } }),
  );
}

/** Goes on to a scene, or into free play (`sectionId` null), from the visit the viewer saw as current. */
export function changeScene(campaignId: string, body: SceneChange) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/game-table/scene", { params: { path: { campaignId } }, body }));
}

export function takeSceneBack(campaignId: string, expectedVisitId: string | null) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/game-table/scene/back", { params: { path: { campaignId } }, body: { expectedVisitId } }),
  );
}

/** Notes a scene's outcome (null: none) or ticks one of its steps. */
export function updateVisit(campaignId: string, visitId: string, body: VisitChange) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/game-table/visits/{visitId}", { params: { path: { campaignId, visitId } }, body }),
  );
}

/** Takes over one effect of a scene; an item goes to the character named. */
export function applyEffect(campaignId: string, visitId: string, effectKey: string, characterAssetId: string | null) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/game-table/visits/{visitId}/effects/{effectKey}", {
      params: { path: { campaignId, visitId, effectKey } },
      body: { characterAssetId },
    }),
  );
}

/** What the players' board shows of the running session. */
export type GameBoard = ApiData<"getGameBoard">;

export function getGameBoard(campaignId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/board", { params: { path: { campaignId } } }));
}

/** Shows a scene (in a variant), content or a character on the players' board; null takes off what it shows. */
export function showOnBoard(campaignId: string, assetId: string | null, variantKey: string | null = null) {
  return unwrap(
    api.PUT("/api/v1/campaigns/{campaignId}/game-table/board", { params: { path: { campaignId } }, body: { assetId, variantKey } }),
  );
}

/** Shows one of the campaign's pictures by itself on the players' board; null takes off what it shows. */
export function showPictureOnBoard(campaignId: string, mediaId: string | null) {
  return unwrap(
    api.PUT("/api/v1/campaigns/{campaignId}/game-table/board", { params: { path: { campaignId } }, body: { assetId: null, mediaId } }),
  );
}

export function moveCharacters(campaignId: string, characterAssetIds: string[], locationAssetId: string | null) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/game-table/whereabouts", {
      params: { path: { campaignId } },
      body: { characterAssetIds, locationAssetId },
    }),
  );
}
