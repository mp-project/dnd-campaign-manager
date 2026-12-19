# campaigns (frontend module)

Dashboard, campaign overview and the player overview.

## Dashboard (`DashboardView`)

- Greeting with the next session and waiting invitations.
- Campaign cards with the picture (`CampaignPicture` of `media`: the display variant, else the wing seal on a colour from the campaign id), next and last session, members as avatars.
- Side column:
  - `UpcomingSessionsCard`: sessions, answering in place;
  - `RecentContentCard`: history, opening through the kind's route by the account's role;
  - `LibraryShortcutCard`: marketplace (storage, newest packages);
  - `MyInvitationsCard` only while any wait.
- The game master sets the picture with `CampaignPictureField` (settings › Allgemein, the overview banner's dialog), which uploads and chooses at once.

## Player overview (`PlayerOverviewView`, `/k/<campaign>/spiel`)

- `CampaignBanner`, shared with the game master's overview (which changes name and state there). Slots `facts` and `actions`: the player's names the game master, sessions played and the party's characters, and offers "Mein Charakter".
- Then cards of their modules:
  - `NextSession` (sessions): the next session not called off, answers, a player answering right there; with `all` every planned one ("Geplante Sessions"), as in the player view; also on the game master's overview with "Session planen";
  - `PastSessions` ("Vergangene Sessions"): the last five played, each opening to recap, who came and `SessionChronicle`, the newest open;
  - `ActiveQuests`;
  - the campaign's description;
  - `OwnCharacters` and `GroupSummary` (characters): own characters with portrait and level; the game master first, then members with their characters;
  - `RecentDiscoveries` (content-shares): a tile per kind with its count leading to that tab of the discoveries, then `revealedSharesQuery`, the player's shares newest reveal first with the kind in the singular, opened through `useContentOpener`.
- Game master and editors may open the player view too: there `RecentDiscoveries` lists the campaign's shares ("Zuletzt freigegeben") and `OwnCharacters` is left out.
- Answer buttons (`canAnswer`) are hidden in read-only campaigns.
- Letter `CAMPAIGN_DELETED`: `CampaignDeletedLetter` (who, when, what it means for the reader).
