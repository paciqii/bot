function readText(name) {
  return String(process.env[name] || "").trim();
}

function readDiscordId(name) {
  const value = readText(name);
  return /^\d{17,20}$/.test(value) ? value : "";
}

function readDiscordIdList(name) {
  return Array.from(
    new Set(
      readText(name)
        .split(/[|,\s]+/)
        .map((value) => value.trim())
        .filter((value) => /^\d{17,20}$/.test(value))
    )
  );
}

const ticketAlertRoleIds = readDiscordIdList("TICKET_ALERT_ROLE_ID");
const ticketComplianceRoleIds = readDiscordIdList("TICKET_COMPLIANCE_ROLE_ID");

const SERVER_CONFIG = Object.freeze({
  guildId: readDiscordId("GUILD_ID"),
  channels: Object.freeze({
    commsTicketCategory: readDiscordId("COMMS_TICKET_CATEGORY_ID"),
    helpTicketCategory: readDiscordId("HELP_TICKET_CATEGORY_ID"),
    automodLinkMedia: readDiscordId("AUTOMOD_LINK_MEDIA_CHANNEL_ID"),
    ticketTranscript: readDiscordId("TICKET_TRANSCRIPT_CHANNEL_ID"),
    serverTagAnnounce: readDiscordId("SERVER_TAG_ANNOUNCE_CHANNEL_ID"),
    bnsifyPromoAnnounce: readDiscordId("BNSIFY_PROMO_ANNOUNCE_CHANNEL_ID"),
    memberDiaryRules: readDiscordId("MEMBER_DIARY_RULES_CHANNEL_ID"),
    inviteLog: readDiscordId("INVITE_LOG_CHANNEL_ID"),
    counting: readDiscordId("COUNTING_CHANNEL_ID"),
    memberCountVoice: readDiscordId("MEMBER_COUNT_VOICE_CHANNEL_ID"),
    memberJoinPing: readDiscordIdList("MEMBER_JOIN_PING_CHANNEL_IDS"),
    itemVouchCount: readDiscordId("ITEM_VOUCH_COUNT_CHANNEL_ID"),
    ugcVouchCount: readDiscordId("UGC_VOUCH_COUNT_CHANNEL_ID"),
    reviewCount: readDiscordId("REVIEW_COUNT_CHANNEL_ID"),
    proofLogCount: readDiscordId("PROOF_LOG_COUNT_CHANNEL_ID"),
    orderCommand: readDiscordId("ORDER_COMMAND_CHANNEL_ID"),
    orderQueue: readDiscordId("ORDER_QUEUE_CHANNEL_ID"),
    legacyOrderPanel: readDiscordId("LEGACY_ORDER_PANEL_CHANNEL_ID"),
    ticketStatus: readDiscordId("TICKET_STATUS_CHANNEL_ID"),
    tos: readDiscordId("TOS_CHANNEL_ID"),
    verifyReaction: readDiscordId("VERIFY_REACTION_CHANNEL_ID"),
    additionalReview: readDiscordId("ADDITIONAL_REVIEW_CHANNEL_ID"),
    rules: readDiscordId("RULES_CHANNEL_ID"),
    trade: readDiscordId("TRADE_CHANNEL_ID"),
    bnsifyReward: readDiscordId("BNSIFY_REWARD_CHANNEL_ID"),
    ticketPanelInfo: readDiscordIdList("TICKET_PANEL_INFO_CHANNEL_IDS"),
    threadTicketInfo: readDiscordIdList("THREAD_TICKET_INFO_CHANNEL_IDS"),
    xpActive: readDiscordIdList("XP_ACTIVE_CHANNEL_IDS")
  }),
  messages: Object.freeze({
    verifyReaction: readDiscordId("VERIFY_REACTION_MESSAGE_ID")
  }),
  roles: Object.freeze({
    admin: readDiscordId("ADMIN_ROLE_ID"),
    seller: readDiscordId("SELLER_ROLE_ID"),
    automodRestricted: readDiscordId("AUTOMOD_RESTRICTED_ROLE_ID"),
    buyer: readDiscordId("BUYER_ROLE_ID"),
    customer: readDiscordId("CUSTOMER_ROLE_ID"),
    queueSpender: readDiscordId("QUEUE_SPENDER_ROLE_ID"),
    ticketAlert: ticketAlertRoleIds[0] || "",
    ticketAlertIds: ticketAlertRoleIds,
    ticketCompliance: ticketComplianceRoleIds[0] || "",
    ticketComplianceIds: ticketComplianceRoleIds,
    serverTag: readDiscordId("SERVER_TAG_ROLE_ID"),
    bnsifyPromo: readDiscordId("BNSIFY_PROMO_ROLE_ID"),
    memberDiary: readDiscordId("MEMBER_DIARY_ROLE_ID"),
    verifiedCreator: readDiscordId("VERIFIED_CREATOR_ROLE_ID"),
    automodExempt: readDiscordIdList("AUTOMOD_EXEMPT_ROLE_IDS"),
    ticketAccess: readDiscordIdList("TICKET_ACCESS_ROLE_IDS"),
    ticketControl: readDiscordIdList("TICKET_CONTROL_ROLE_IDS"),
    panelAccess: readDiscordIdList("PANEL_ACCESS_ROLE_IDS"),
    threadTicketAutoAdd: readDiscordIdList("THREAD_TICKET_AUTO_ADD_ROLE_IDS"),
    slashCommandAllowed: readDiscordIdList("SLASH_COMMAND_ALLOWED_ROLE_IDS"),
    orderCommandExtraAllowed: readDiscordIdList("ORDER_COMMAND_EXTRA_ALLOWED_ROLE_IDS"),
    giveawayAllowed: readDiscordIdList("GIVEAWAY_ALLOWED_ROLE_IDS"),
    staffActivityTracked: readDiscordIdList("STAFF_ACTIVITY_TRACKED_ROLE_IDS"),
    stockEditor: readDiscordIdList("STOCK_EDITOR_ROLE_IDS"),
    orderControl: readDiscordIdList("ORDER_CONTROL_ROLE_IDS"),
    verify: readDiscordIdList("VERIFY_ROLE_IDS"),
    ownerAccess: readDiscordIdList("OWNER_ACCESS_ROLE_IDS")
  })
});

module.exports = {
  readDiscordId,
  readDiscordIdList,
  SERVER_CONFIG
};
