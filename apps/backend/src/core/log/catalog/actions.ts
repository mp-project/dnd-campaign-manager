import { z } from "zod";

import { defineActionEvent } from "#core/log/events/definition";

/**
 * The log events of the history's actions: one line per committed action, named for what
 * happened (`note.created`), with the stored action name beside it (`note.create`, kept for the
 * history and its undo rights). Groups are keyed like the modules' `<X>_ACTIONS`, which they build
 * with `actionNames(ACTION_EVENTS.<group>)`; a new action is added here.
 */

/** Content on assets that is created, changed, archived and brought back. */
function contentActions(subject: string, prefix = subject) {
  return {
    create: defineActionEvent({ type: `${subject}.created`, action: `${prefix}.create`, subject }),
    update: defineActionEvent({ type: `${subject}.updated`, action: `${prefix}.update`, subject }),
    delete: defineActionEvent({ type: `${subject}.archived`, action: `${prefix}.delete`, subject }),
    restore: defineActionEvent({ type: `${subject}.restored`, action: `${prefix}.restore`, subject }),
  };
}

const note = contentActions("note");
const npc = contentActions("npc");
/**
 * Characters of the players: who they are, what they are built of (the sheet is computed from it),
 * and the items they hold (an item added, or changed, dropped or given through the sheet).
 */
const character = {
  ...contentActions("character"),
  addItem: defineActionEvent({ type: "character.itemAdded", action: "character.addItem", subject: "character" }),
  changeItem: defineActionEvent({ type: "character.itemChanged", action: "character.changeItem", subject: "character" }),
  levelUp: defineActionEvent({ type: "character.leveledUp", action: "character.levelUp", subject: "character" }),
  awardExperience: defineActionEvent({ type: "character.experienceAwarded", action: "character.awardExperience", subject: "character" }),
  grantMilestone: defineActionEvent({ type: "character.milestoneGranted", action: "character.grantMilestone", subject: "character" }),
  completeImport: defineActionEvent({ type: "character.importCompleted", action: "character.completeImport", subject: "character" }),
};
const faction = contentActions("faction");
/** Music of a campaign: playlists and sounds (ambience, effects). */
const playlist = contentActions("playlist");
const sound = contentActions("sound");
/** Encounters: their content, copies, and the game's state with its outcome, which books the group's reputation. */
const encounter = {
  ...contentActions("encounter"),
  changeState: defineActionEvent({ type: "encounter.stateChanged", action: "encounter.changeState", subject: "encounter" }),
  duplicate: defineActionEvent({ type: "encounter.duplicated", action: "encounter.duplicate", subject: "encounter" }),
};

/** Quests: their content, and the game's state and runs, which book the group's reputation. */
const quest = {
  ...contentActions("quest"),
  changeState: defineActionEvent({ type: "quest.stateChanged", action: "quest.changeState", subject: "quest" }),
  rerun: defineActionEvent({ type: "quest.rerun", action: "quest.rerun", subject: "quest" }),
};
/** Storylines and their scenes (own assets): content, archiving the storyline takes its scenes along. */
const storyline = {
  ...contentActions("storyline"),
  createSection: defineActionEvent({ type: "storylineSection.created", action: "storyline.section.create", subject: "storylineSection" }),
  updateSection: defineActionEvent({ type: "storylineSection.updated", action: "storyline.section.update", subject: "storylineSection" }),
  deleteSection: defineActionEvent({ type: "storylineSection.archived", action: "storyline.section.delete", subject: "storylineSection" }),
  restoreSection: defineActionEvent({ type: "storylineSection.restored", action: "storyline.section.restore", subject: "storylineSection" }),
  purgeSection: defineActionEvent({ type: "storylineSection.deleted", action: "storyline.section.purge", subject: "storylineSection" }),
};
/** Game sessions: their planning, the invitation of the participants, calling them off, starting them at the game table and closing played ones. */
const session = {
  ...contentActions("session"),
  invite: defineActionEvent({ type: "session.invited", action: "session.invite", subject: "session" }),
  cancel: defineActionEvent({ type: "session.cancelled", action: "session.cancel", subject: "session" }),
  start: defineActionEvent({ type: "session.started", action: "session.start", subject: "session" }),
  applySceneEffect: defineActionEvent({ type: "session.sceneEffectApplied", action: "session.applySceneEffect", subject: "session" }),
  withdrawStart: defineActionEvent({ type: "session.startWithdrawn", action: "session.withdrawStart", subject: "session" }),
  close: defineActionEvent({ type: "session.closed", action: "session.close", subject: "session" }),
};
const monster = {
  ...contentActions("monster"),
  duplicate: defineActionEvent({ type: "monster.duplicated", action: "monster.duplicate", subject: "monster" }),
};
const location = {
  ...contentActions("location"),
  savePositions: defineActionEvent({ type: "locationPosition.saved", action: "location.position.save", subject: "locationPosition" }),
  createMarker: defineActionEvent({ type: "locationMarker.created", action: "location.marker.create", subject: "locationMarker" }),
  updateMarker: defineActionEvent({ type: "locationMarker.updated", action: "location.marker.update", subject: "locationMarker" }),
  deleteMarker: defineActionEvent({ type: "locationMarker.deleted", action: "location.marker.delete", subject: "locationMarker" }),
};
const feature = contentActions("feature");
const characterClass = {
  ...contentActions("class"),
  fork: defineActionEvent({ type: "class.forked", action: "class.fork", subject: "class" }),
};
const subclass = {
  ...contentActions("subclass"),
  purge: defineActionEvent({ type: "subclass.deleted", action: "subclass.purge", subject: "subclass" }),
};
const feat = {
  ...contentActions("feat"),
  fork: defineActionEvent({ type: "feat.forked", action: "feat.fork", subject: "feat" }),
};
const background = {
  ...contentActions("background"),
  fork: defineActionEvent({ type: "background.forked", action: "background.fork", subject: "background" }),
};

const species = {
  ...contentActions("species"),
  createVariant: defineActionEvent({ type: "speciesVariant.created", action: "species.variant.create", subject: "speciesVariant" }),
  updateVariant: defineActionEvent({ type: "speciesVariant.updated", action: "species.variant.update", subject: "speciesVariant" }),
  deleteVariant: defineActionEvent({ type: "speciesVariant.archived", action: "species.variant.delete", subject: "speciesVariant" }),
  restoreVariant: defineActionEvent({ type: "speciesVariant.restored", action: "species.variant.restore", subject: "speciesVariant" }),
  purgeVariant: defineActionEvent({ type: "speciesVariant.deleted", action: "species.variant.purge", subject: "speciesVariant" }),
  fork: defineActionEvent({ type: "species.forked", action: "species.fork", subject: "species" }),
};

const spellList = contentActions("spellList");
const spell = {
  ...contentActions("spell"),
  fork: defineActionEvent({ type: "spell.forked", action: "spell.fork", subject: "spell" }),
  createList: spellList.create,
  updateList: spellList.update,
  deleteList: spellList.delete,
  restoreList: spellList.restore,
};

function instanceAction(type: string, verb: string) {
  return defineActionEvent({ type: `itemInstance.${type}`, action: `itemInstance.${verb}`, subject: "itemInstance" });
}

const item = {
  ...contentActions("item"),
  fork: defineActionEvent({ type: "item.forked", action: "item.fork", subject: "item" }),
  createInstance: instanceAction("created", "create"),
  updateInstance: instanceAction("updated", "update"),
  deleteInstance: instanceAction("deleted", "delete"),
  transfer: instanceAction("transferred", "transfer"),
  split: instanceAction("split", "split"),
  merge: instanceAction("merged", "merge"),
  adjustQuantity: instanceAction("quantityAdjusted", "adjustQuantity"),
  equip: instanceAction("equipped", "equip"),
  attune: instanceAction("attuned", "attune"),
  spendCharge: instanceAction("chargeSpent", "spendCharge"),
  identify: instanceAction("identified", "identify"),
};

const asset = {
  update: defineActionEvent({ type: "asset.updated", action: "asset.update", subject: "asset" }),
  archive: defineActionEvent({ type: "asset.archived", action: "asset.archive", subject: "asset" }),
  restore: defineActionEvent({ type: "asset.restored", action: "asset.restore", subject: "asset" }),
  updateTags: defineActionEvent({ type: "asset.tagsChanged", action: "asset.updateTags", subject: "asset" }),
  updateLicense: defineActionEvent({ type: "asset.licenseChanged", action: "asset.updateLicense", subject: "asset" }),
  updateLanguage: defineActionEvent({ type: "asset.languageChanged", action: "asset.updateLanguage", subject: "asset" }),
  updateTranslation: defineActionEvent({ type: "asset.translationChanged", action: "asset.updateTranslation", subject: "asset" }),
  /** An import gives content it created the tags, licence, language and pictures the file brought. */
  completeImport: defineActionEvent({ type: "asset.importCompleted", action: "asset.completeImport", subject: "asset" }),
};

const assetLink = {
  create: defineActionEvent({ type: "assetLink.created", action: "assetLink.create", subject: "assetLink" }),
  update: defineActionEvent({ type: "assetLink.updated", action: "assetLink.update", subject: "assetLink" }),
  delete: defineActionEvent({ type: "assetLink.deleted", action: "assetLink.delete", subject: "assetLink" }),
};

const assetMedia = {
  attach: defineActionEvent({ type: "assetMedia.attached", action: "assetMedia.attach", subject: "assetMedia" }),
  update: defineActionEvent({ type: "assetMedia.updated", action: "assetMedia.update", subject: "assetMedia" }),
  detach: defineActionEvent({ type: "assetMedia.detached", action: "assetMedia.detach", subject: "assetMedia" }),
};

const tag = {
  create: defineActionEvent({ type: "tag.created", action: "tag.create", subject: "tag" }),
  update: defineActionEvent({ type: "tag.updated", action: "tag.update", subject: "tag" }),
  delete: defineActionEvent({ type: "tag.deleted", action: "tag.delete", subject: "tag" }),
};

const ruleset = {
  create: defineActionEvent({ type: "ruleset.created", action: "ruleset.create", subject: "ruleset" }),
  update: defineActionEvent({ type: "ruleset.updated", action: "ruleset.update", subject: "ruleset" }),
  delete: defineActionEvent({ type: "ruleset.deleted", action: "ruleset.delete", subject: "ruleset" }),
};

const campaign = {
  create: defineActionEvent({ type: "campaign.created", action: "campaign.create", subject: "campaign" }),
  update: defineActionEvent({ type: "campaign.updated", action: "campaign.update", subject: "campaign" }),
  archive: defineActionEvent({ type: "campaign.archived", action: "campaign.archive", subject: "campaign" }),
  restore: defineActionEvent({ type: "campaign.restored", action: "campaign.restore", subject: "campaign" }),
  advanceTime: defineActionEvent({ type: "campaign.timeAdvanced", action: "campaign.advanceTime", subject: "campaign" }),
  correctTime: defineActionEvent({ type: "campaign.timeCorrected", action: "campaign.correctTime", subject: "campaign" }),
};

const MEMBER_DETAILS = { userId: z.string().optional(), from: z.string().optional(), to: z.string().optional() };

/** Who belongs to a campaign and with which role: kept as long as the security events. */
const campaignMembership = {
  join: defineActionEvent({
    type: "campaignMembership.joined",
    action: "campaignMembership.join",
    subject: "campaignMembership",
    security: true,
    details: MEMBER_DETAILS,
  }),
  updateRole: defineActionEvent({
    type: "campaignMembership.roleChanged",
    action: "campaignMembership.updateRole",
    subject: "campaignMembership",
    security: true,
    details: MEMBER_DETAILS,
  }),
  revoke: defineActionEvent({
    type: "campaignMembership.revoked",
    action: "campaignMembership.revoke",
    subject: "campaignMembership",
    security: true,
    details: MEMBER_DETAILS,
  }),
};

const campaignSettings = {
  updateTableRules: defineActionEvent({
    type: "campaignSettings.tableRulesChanged",
    action: "campaignSettings.updateTableRules",
    subject: "campaignSettings",
  }),
  updatePlayerRights: defineActionEvent({
    type: "campaignSettings.playerRightsChanged",
    action: "campaignSettings.updatePlayerRights",
    subject: "campaignSettings",
  }),
  updateGameTable: defineActionEvent({
    type: "campaignSettings.gameTableChanged",
    action: "campaignSettings.updateGameTable",
    subject: "campaignSettings",
  }),
  updateUnits: defineActionEvent({
    type: "campaignSettings.unitsChanged",
    action: "campaignSettings.updateUnits",
    subject: "campaignSettings",
  }),
  updateContentFilter: defineActionEvent({
    type: "campaignSettings.contentFilterChanged",
    action: "campaignSettings.updateContentFilter",
    subject: "campaignSettings",
  }),
  updateReputation: defineActionEvent({
    type: "campaignSettings.reputationChanged",
    action: "campaignSettings.updateReputation",
    subject: "campaignSettings",
  }),
  updateParty: defineActionEvent({
    type: "campaignSettings.partyChanged",
    action: "campaignSettings.updateParty",
    subject: "campaignSettings",
  }),
  updateProgression: defineActionEvent({
    type: "campaignSettings.progressionChanged",
    action: "campaignSettings.updateProgression",
    subject: "campaignSettings",
  }),
};

/** Story flags of a campaign (`campaign-state`): created, changed (also set or unset) and deleted. */
const campaignFlag = {
  create: defineActionEvent({ type: "campaignFlag.created", action: "campaignFlag.create", subject: "campaignFlag" }),
  update: defineActionEvent({ type: "campaignFlag.changed", action: "campaignFlag.update", subject: "campaignFlag" }),
  delete: defineActionEvent({ type: "campaignFlag.deleted", action: "campaignFlag.delete", subject: "campaignFlag" }),
};

/**
 * The group's reputation: opening an account, a change by hand and taking a change back, and the
 * changes of an exported campaign taken over as they were.
 */
const reputation = {
  createAccount: defineActionEvent({
    type: "reputationAccount.created",
    action: "reputation.createAccount",
    subject: "reputationAccount",
  }),
  adjust: defineActionEvent({ type: "reputation.adjusted", action: "reputation.adjust", subject: "reputationEntry" }),
  reverse: defineActionEvent({ type: "reputation.reversed", action: "reputation.reverse", subject: "reputationEntry" }),
  takeOver: defineActionEvent({ type: "reputation.takenOver", action: "reputation.takeOver", subject: "reputationEntry" }),
};

/** Changes of an administrator to an account (role, status): kept as long as the security events. */
const user = {
  update: defineActionEvent({ type: "user.updated", action: "user.update", subject: "user", security: true }),
  disable: defineActionEvent({ type: "user.disabled", action: "user.disable", subject: "user", security: true }),
  requestDeletion: defineActionEvent({
    type: "user.deletionRequested",
    action: "user.requestDeletion",
    subject: "user",
    security: true,
  }),
  retain: defineActionEvent({ type: "user.retained", action: "user.retain", subject: "user", security: true }),
  lock: defineActionEvent({ type: "user.locked", action: "user.lock", subject: "user", security: true }),
  /** An administrator unlocked the account, or its lock ran out (`accounts.locks`, actor `system`). */
  unlock: defineActionEvent({ type: "user.unlocked", action: "user.unlock", subject: "user", security: true }),
};

/** Undoing a change and restoring a version; the subject is the row it was done to. */
const history = {
  revert: defineActionEvent({ type: "history.reverted", action: "history.revert", subject: "entity" }),
  restore: defineActionEvent({ type: "history.restored", action: "history.restore", subject: "entity" }),
};

export const ACTION_EVENTS = {
  asset,
  assetLink,
  assetMedia,
  background,
  campaign,
  campaignFlag,
  campaignMembership,
  campaignSettings,
  class: characterClass,
  faction,
  monster,
  feat,
  feature,
  history,
  item,
  location,
  note,
  npc,
  character,
  playlist,
  quest,
  encounter,
  storyline,
  reputation,
  ruleset,
  session,
  sound,
  species,
  spell,
  subclass,
  tag,
  user,
};
