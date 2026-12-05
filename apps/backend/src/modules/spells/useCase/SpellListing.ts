import type { PublicService } from "#core/app/publicService";
import type { ContentReadPurpose } from "#core/content/access";
import type { RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import type { AssetRow, AssetsService, ContentAccess } from "#src/modules/assets/index";
import type {
  RequestCampaignSpellListsQueryDto,
  RequestCampaignSpellsQueryDto,
  RequestSpellCatalogQueryDto,
  RequestSpellListCatalogQueryDto,
  RequestSystemSpellListsQueryDto,
  RequestSystemSpellsQueryDto,
} from "#src/modules/spells/domain/dto/RequestSpellDto";
import {
  type ResponseSpellListDto,
  type ResponseSpellListListDto,
  toSpellListItemFullResponse,
  toSpellListItemPlayerResponse,
  toSpellListListItemFullResponse,
  toSpellListListItemPlayerResponse,
  toSpellListPageResponse,
  toSpellPageResponse,
} from "#src/modules/spells/domain/dto/ResponseSpellDto";
import type {
  SpellListMembership,
  SpellListPage,
  SpellPage,
} from "#src/modules/spells/domain/repository/SpellsRepository";
import type { SpellsService } from "#src/modules/spells/service/SpellsService";

/**
 * The spell list a class refers to (`spellcasting.spellListAssetId`), after checking that the
 * viewer may read the class in the catalog of the campaign; null for classes without one. Provided
 * by the classes module.
 */
type ClassSpellListPort = (
  access: ContentAccess,
  classId: string,
) => Promise<string | null>;

type SpellsQuery = RequestCampaignSpellsQueryDto & Partial<Pick<RequestSpellCatalogQueryDto, "list" | "class">>;

/** Shared by the list use cases. Lists carry no definitions; those come with the detail view. */
export class SpellListing {
  constructor(
    private readonly spellsService: SpellsService,
    private readonly assetsService: PublicService<AssetsService>,
    private readonly classSpellList: ClassSpellListPort,
  ) {}

  async listCampaign(
    context: RequestContext,
    input: { campaignId: string; query: RequestCampaignSpellsQueryDto },
  ): Promise<ResponseSpellListDto> {
    return this.listInCampaign(context, input.campaignId, input.query, "MANAGE");
  }

  /**
   * What the campaign may use: active global spells for its ruleset and its own spells (for players
   * only released ones or those of released lists), plus archived spells the campaign still uses,
   * marked `selectable: false`. `list` and `class` keep the spells of that list in the campaign.
   */
  async listCatalog(
    context: RequestContext,
    input: { campaignId: string; query: RequestSpellCatalogQueryDto },
  ): Promise<ResponseSpellListDto> {
    return this.listInCampaign(context, input.campaignId, input.query, "CATALOG");
  }

  async listSystem(context: RequestContext, query: RequestSystemSpellsQueryDto): Promise<ResponseSpellListDto> {
    this.assetsService.assertAuthenticated(context);

    const { db, repository } = this.spellsService;
    const page = await repository.listPage(db, {
      ...this.baseFilter(query),
      where: this.assetsService.globalListWhere(context, query),
    });

    const admin = isSysAdminRole(context.systemRole);

    // Outside a campaign: the global lists everybody reads (administrators also drafts).
    return this.toResponse(page, admin, query.limit, async (lists) =>
      new Set(
        lists
          .filter((list) => list.scope === "SYSTEM" && (list.status === "ACTIVE" || (admin && list.status === "DRAFT")))
          .map((list) => list.id),
      ),
    );
  }

  async listCampaignLists(
    context: RequestContext,
    input: { campaignId: string; query: RequestCampaignSpellListsQueryDto },
  ): Promise<ResponseSpellListListDto> {
    return this.listListsInCampaign(context, input.campaignId, input.query, "MANAGE");
  }

  async listListCatalog(
    context: RequestContext,
    input: { campaignId: string; query: RequestSpellListCatalogQueryDto },
  ): Promise<ResponseSpellListListDto> {
    return this.listListsInCampaign(context, input.campaignId, input.query, "CATALOG");
  }

  async listSystemLists(
    context: RequestContext,
    query: RequestSystemSpellListsQueryDto,
  ): Promise<ResponseSpellListListDto> {
    this.assetsService.assertAuthenticated(context);

    const { db, listRepository } = this.spellsService;
    const page = await listRepository.listPage(db, {
      limit: query.limit,
      cursor: query.cursor,
      search: query.search,
      where: this.assetsService.globalListWhere(context, query),
    });

    return this.toListResponse(page, isSysAdminRole(context.systemRole), query.limit);
  }

  private async listInCampaign(
    context: RequestContext,
    campaignId: string,
    query: SpellsQuery & { scope?: RequestSpellCatalogQueryDto["scope"] },
    purpose: ContentReadPurpose,
  ): Promise<ResponseSpellListDto> {
    const access = await this.assetsService.access(context, campaignId);
    const memberships = await this.membershipsOf(access, query);
    const { db, repository } = this.spellsService;
    const page = await repository.listPage(db, {
      ...this.baseFilter(query),
      ...memberships,
      where: access.listWhere(purpose, { scope: query.scope, status: query.status }),
    });

    return this.toResponse(page, access.isFullView, query.limit, (lists) => access.readableIds("CATALOG", lists, db));
  }

  /**
   * The lists the query asks for: `list` as one group (any of them), `class` as another. A list or
   * class the viewer can't read is 404.
   */
  private async membershipsOf(
    access: ContentAccess,
    query: SpellsQuery,
  ): Promise<{ memberOf: (SpellListMembership | null)[]; memberOfAny?: SpellListMembership[] }> {
    const memberOf: (SpellListMembership | null)[] = [];
    let memberOfAny: SpellListMembership[] | undefined;

    if (query.list?.length) {
      memberOfAny = [];

      for (const listId of new Set(query.list)) {
        const found = await this.spellsService.requireReadableSpellList(access, listId, "CATALOG");

        memberOfAny.push(this.spellsService.membershipOf(found));
      }
    }

    if (query.class) {
      // A class without a list, or with one the viewer may not read, has no spells to show.
      const listAssetId = await this.classSpellList(access, query.class);
      const list =
        listAssetId === null ? null : await this.spellsService.findReadableListByAsset(access, listAssetId);

      memberOf.push(list === null ? null : this.spellsService.membershipOf(list));
    }

    return { memberOf, ...(memberOfAny ? { memberOfAny } : {}) };
  }

  private async listListsInCampaign(
    context: RequestContext,
    campaignId: string,
    query: RequestCampaignSpellListsQueryDto & { scope?: RequestSpellListCatalogQueryDto["scope"] },
    purpose: ContentReadPurpose,
  ): Promise<ResponseSpellListListDto> {
    const access = await this.assetsService.access(context, campaignId);
    const { db, listRepository } = this.spellsService;
    const page = await listRepository.listPage(db, {
      limit: query.limit,
      cursor: query.cursor,
      search: query.search,
      where: access.listWhere(purpose, { scope: query.scope, status: query.status }),
    });

    return this.toListResponse(page, access.isFullView, query.limit);
  }

  private baseFilter(query: RequestCampaignSpellsQueryDto) {
    return {
      limit: query.limit,
      cursor: query.cursor,
      level: query.level,
      maxLevel: query.maxLevel,
      school: query.school,
      ritual: query.ritual,
      concentration: query.concentration,
      component: query.component,
      effect: query.effect,
      search: query.search,
      assetId: query.assetId,
    };
  }

  /** A page of spells, each with the lists it belongs to that `readableLists` keeps. */
  private async toResponse(
    page: SpellPage,
    fullView: boolean,
    limit: number,
    readableLists: (lists: readonly AssetRow[]) => Promise<ReadonlySet<string>>,
  ): Promise<ResponseSpellListDto> {
    const lists = await this.spellsService.listsOfSpells(page.items, readableLists);
    const listsOf = (assetId: string) => lists.get(assetId) ?? [];

    if (!fullView) {
      return toSpellPageResponse({
        page,
        data: page.items.map((item) => toSpellListItemPlayerResponse(item, listsOf(item.asset.id))),
        limit,
      });
    }

    const records = await this.spellsService.loadRecords(this.spellsService.db, page.items);

    return toSpellPageResponse({
      page,
      data: records.map((record) => toSpellListItemFullResponse(record, listsOf(record.asset.id))),
      limit,
    });
  }

  private async toListResponse(
    page: SpellListPage,
    fullView: boolean,
    limit: number,
  ): Promise<ResponseSpellListListDto> {
    if (!fullView) {
      return toSpellListPageResponse({ page, data: page.items.map(toSpellListListItemPlayerResponse), limit });
    }

    const records = await this.spellsService.loadListRecords(this.spellsService.db, page.items);

    return toSpellListPageResponse({ page, data: records.map(toSpellListListItemFullResponse), limit });
  }
}
