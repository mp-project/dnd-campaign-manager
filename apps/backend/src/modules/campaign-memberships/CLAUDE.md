# campaign-memberships (backend module)

Members of a campaign; tracked `campaignMembership`.

- The owner is a member with role `EDITOR`, marked `isOwner`, can't be demoted/removed.
- Member lists name `userId`.
- The membership that results from accepting an invitation is tracked; invitations themselves are untracked. Invitations: `../campaign-invitations/CLAUDE.md`.
