import { NotFoundError } from "#core/error/http/index";
import {
  type CampaignInvitationPreviewResponseDto,
  toCampaignInvitationPreviewResponse,
} from "#src/modules/campaign-invitations/domain/dto/PreviewCampaignInvitationDto";
import type { CampaignInvitationsService } from "#src/modules/campaign-invitations/service/CampaignInvitationsService";

/**
 * The invitation behind an email's token, for anybody holding the link (public; the token is the
 * secret): campaign name, who invited, role and end, or only why it is closed. Unknown tokens 404.
 * Nothing is written; accepting and declining need the addressed account.
 */
export class PreviewCampaignInvitationUseCase {
  constructor(private readonly invitationsService: CampaignInvitationsService) {}

  async execute(token: string): Promise<CampaignInvitationPreviewResponseDto> {
    const preview = await this.invitationsService.previewByToken(token, new Date());
    if (!preview) throw new NotFoundError("Campaign invitation not found");
    return toCampaignInvitationPreviewResponse(preview);
  }
}
