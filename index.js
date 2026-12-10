require("dotenv").config();
const crypto = require("node:crypto");
const path = require("node:path");
const {
  Client,
  Collection,
  GatewayIntentBits,
  Partials,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActivityType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
  MessageType,
  AttachmentBuilder,
  REST,
  Routes,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder
} = require("discord.js");
const { collectRuntimeCommands } = require("./src/utils/commandLoader");
const {
  isBenignInteractionResponseError,
  safeInteractionDeferReply,
  safeInteractionReply
} = require("./src/utils/interactionResponses");
const {
  PAYMENT_METHOD_CONFIG,
  PAYMENT_ORDER_WAIT_TEXT
} = require("./src/constants/paymentEmbeds");
const {
  EMBED_COPY,
  PLAIN_TEXT_COPY,
  MEMBER_WELCOME_DM_TEXT,
  MEMBER_DIARY_RULES_TEXT,
  MAIN_TICKET_PANEL_TEXT,
  NEW_ORDER_TEXT,
  FASTPASS_OPTIONS_TEXT,
  SUPPORT_TICKET_WELCOME_TEXT,
  TICKET_TOS_ACCEPTED_MARKER,
  TICKET_TOS_TEXT,
  TICKET_ACCEPT_REMINDER_TEXT,
  TICKET_ACCEPTED_START_PROMPTS,
  TICKET_INTENT_PROMPT_TEXT,
  TICKET_FORM_FILL_PROMPT_TEXT,
  TICKET_COMPLIANCE_TEXT,
  UGC_FORM_MARKERS,
  UGC_FORM_TEXT,
  REVISION_REQUEST_TEXT,
  COMS_SERVICES_MENU_TEXT,
  COMS_SERVICE_OPTIONS,
  COMS_SERVICE_LAYOUTS,
  DISCORD_SERVICES_MENU_TEXT,
  DISCORD_SERVICE_OPTIONS,
  DISCORD_SERVICE_LAYOUTS,
  SUPPORT_SERVICES_MENU_TEXT,
  SUPPORT_SERVICE_OPTIONS,
  SUPPORT_SERVICE_LAYOUTS,
  ORDER_FORM_COPY_PROMPT_TEXT
} = require("./src/constants/editableContent");
const {
  initializeStateStore,
  loadCountingStateMap,
  upsertCountingState,
  awardUserMessageXp,
  getInviteStats,
  getInviteMemberJoin,
  registerInviteJoin,
  registerInviteLeave,
  hasBnsifyTrackedUser,
  addBnsifyTrackedUser,
  removeBnsifyTrackedUser,
  hasStartupNoticeBeenSent,
  markStartupNoticeSent,
  loadAutoResponsesByGuild,
  loadThreadTicketConfigsByGuild,
  loadStickyMessagesByGuild,
  upsertStickyMessage,
  getAndIncrementTicketCounter,
  setTicketCounterAtLeast,
  loadTrackedChannelCounterOverrides,
  upsertTrackedChannelCounterOverride,
  loadTicketTosAcceptedChannelIds,
  upsertTicketTosAcceptance,
  deleteTicketTosAcceptance,
  deleteTicketQueueEntry,
  getTicketStatusPanelState,
  getAutomodEscalationState,
  upsertAutomodEscalationState
} = require("./src/services/stateStore");
const roleallModule = require("./src/commands/roleall");
const giveawayModule = require("./src/commands/giveaway");
const pollModule = require("./src/commands/poll");
const helpModule = require("./src/commands/help");
const staffLeaderboardModule = require("./src/commands/staffleaderboard");
const orderModule = require("./src/commands/order");
const verifyPanelModule = require("./src/commands/verifypanel");
const claimeventModule = require("./src/commands/claimevent");
const stickyModule = require("./src/commands/sticky");
const autoResponderModule = require("./src/commands/autoresponse");
const customDropModule = require("./src/commands/customdrop");
const threadTicketConfigModule = require("./src/commands/threadticketconfig");
const ticketOrderWorkflowModule = require("./src/utils/ticketOrderWorkflow");
const { handleAutoResponseMessage } = require("./src/utils/autoResponder");
const {
  buildCategoryTicketChannelName,
  extractTicketSequenceNumberFromName,
  getTicketCounterScope,
  isRecognizedTicketChannelName,
  parseTicketChannelName
} = require("./src/utils/ticketNaming");
const ticketStatusPanelModule = require("./src/utils/ticketStatusPanel");
const { syncAllVouchTotals } = require("./src/utils/vouchSystem");
const {
  buildTicketAccessOverwrite,
  buildTicketHiddenOverwrite,
  syncExistingTicketChannelPermissions
} = require("./src/utils/ticketPermissions");
const ticketAccessModule = require("./src/utils/ticketAccess");
const { SERVER_CONFIG } = require("./src/config/server");

const COMMS_TICKET_CATEGORY_ID = SERVER_CONFIG.channels.commsTicketCategory;
const HELP_TICKET_CATEGORY_ID = SERVER_CONFIG.channels.helpTicketCategory;
const TICKET_CATEGORY_ID = COMMS_TICKET_CATEGORY_ID;
const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;
const SELLER_ROLE_ID = SERVER_CONFIG.roles.seller;
const AUTOMOD_RESTRICTED_ROLE_ID = SERVER_CONFIG.roles.automodRestricted;
const BUYER_ROLE_ID = SERVER_CONFIG.roles.buyer;
const TICKET_ALERT_ROLE_IDS = SERVER_CONFIG.roles.ticketAlertIds;
const TICKET_ALERT_ROLE_ID = TICKET_ALERT_ROLE_IDS[0] || "";
const TICKET_OPENING_STAFF_ROLE_IDS = TICKET_ALERT_ROLE_IDS.filter(
  (roleId) => !SERVER_CONFIG.roles.ownerAccess.includes(roleId)
);
const AUTOMOD_EXEMPT_ROLE_IDS = SERVER_CONFIG.roles.automodExempt;
const AUTOMOD_LINK_MEDIA_CHANNEL_ID = SERVER_CONFIG.channels.automodLinkMedia;
const AUTOMOD_TIMEOUT_MS = 24 * 60 * 60 * 1000;
const AUTOMOD_ALLOWED_LINK_RULES = [
  {
    hostnames: ["dafont.com", "www.dafont.com"],
    allowAnyPath: true
  },
  {
    hostnames: ["roblox.com", "www.roblox.com"],
    exactPaths: ["/home"]
  }
];
const AUTOMOD_IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".avif"]);
const AUTOMOD_SUSPICIOUS_KEYWORDS = [
  "discord.gg",
  "discord.com/invite",
  "nsfw",
  "porn",
  "nude",
  "naked",
  "18+",
  "hentai",
  "onlyfans",
  "rule34",
  "r34",
  "sex",
  "sexy",
  "fetish",
  "cum",
  "boob",
  "boobs",
  "tit",
  "tits",
  "ass",
  "pussy",
  "dick",
  "penis",
  "vagina",
  "slut",
  "xxx"
];
const TICKET_ROLE_IDS = SERVER_CONFIG.roles.ticketAccess;
const TICKET_CONTROL_ROLE_IDS = SERVER_CONFIG.roles.ticketControl;
const TICKET_HELPER_USER_ID = "1479442547058151577";
const PANEL_ACCESS_ROLE_IDS = Array.from(
  new Set([
    ...SERVER_CONFIG.roles.panelAccess,
    ...SERVER_CONFIG.roles.ownerAccess,
    ADMIN_ROLE_ID
  ].filter(Boolean))
);
const TICKET_COMPLIANCE_ROLE_IDS = SERVER_CONFIG.roles.ticketComplianceIds;
const TICKET_COMPLIANCE_ROLE_ID = TICKET_COMPLIANCE_ROLE_IDS[0] || "";
const THREAD_TICKET_AUTO_ADD_ROLE_IDS = SERVER_CONFIG.roles.threadTicketAutoAdd;
const TICKET_TRANSCRIPT_CHANNEL_ID = SERVER_CONFIG.channels.ticketTranscript;
const SERVER_TAG_ROLE_ID = SERVER_CONFIG.roles.serverTag;
const SERVER_TAG_ANNOUNCE_CHANNEL_ID = SERVER_CONFIG.channels.serverTagAnnounce;
const BNSIFY_PROMO_ROLE_ID = SERVER_CONFIG.roles.bnsifyPromo;
const BNSIFY_PROMO_ANNOUNCE_CHANNEL_ID = SERVER_CONFIG.channels.bnsifyPromoAnnounce;
const BNSIFY_PROMO_RECHECK_MS = 2 * 60 * 1000;
const ENABLE_BNSIFY_VANITY_DETECTION = false;
const ENABLE_TICKET_RESET_STARTUP_NOTICE = false;
const MEMBER_DIARY_RULES_CHANNEL_ID = SERVER_CONFIG.channels.memberDiaryRules;
const MEMBER_DIARY_RULES_NOTICE_KEY = `member_diary_rules_v3:${MEMBER_DIARY_RULES_CHANNEL_ID}`;
const MEMBER_DIARY_ROLE_ID = SERVER_CONFIG.roles.memberDiary;
const MEMBER_DIARY_ROLE_BUTTON_ID = "member_diary:claim_role";
const TICKET_PANEL_SELECT_ID = "ticket:open_select";
const COMS_SERVICES_MENU_SELECT_PREFIX = "coms_services_menu:";
const SUPPORT_SERVICES_MENU_SELECT_PREFIX = "support_services_menu:";
const DISCORD_SERVICES_MENU_SELECT_PREFIX = "discord_services_menu:";
const ORDER_LAYOUT_SELECT_COOLDOWN_MS = 60 * 1000;
const orderLayoutSelectCooldowns = new Map();
const TICKET_MODAL_PREFIX = "ticket:request_modal:";
const TICKET_TYPE_UGC = "ugc_services";
const TICKET_TYPE_DISCORD_SERVICES = "discord_services";
const TICKET_TYPE_SUPPORT = "goodies_support";
const CATEGORY_TICKET_TYPE_VALUES = [
  TICKET_TYPE_UGC,
  TICKET_TYPE_DISCORD_SERVICES,
  TICKET_TYPE_SUPPORT
];
const CATEGORY_TICKET_PARENT_IDS = new Set([
  COMMS_TICKET_CATEGORY_ID,
  HELP_TICKET_CATEGORY_ID
].filter(Boolean));
const BNSIFY_PROMO_KEYWORDS = [
  "/wishie",
  "wishie"
];
const INVITE_LOG_CHANNEL_ID = SERVER_CONFIG.channels.inviteLog || SERVER_TAG_ANNOUNCE_CHANNEL_ID;
const INVITE_REJOIN_ABUSE_WINDOW_MS = 2 * 60 * 60 * 1000;
const INVITE_ALT_ACCOUNT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const INVITE_ALT_VERY_NEW_AGE_MS = 2 * 24 * 60 * 60 * 1000;
const JOIN_LEAVE_BAN_WINDOW_MS = 10 * 60 * 1000;
const ACTIVE_XP_BONUS_CHANNEL_IDS = new Set(
  SERVER_CONFIG.channels.xpActive
);
const LEVEL_REWARD_ROLES = String(process.env.XP_LEVEL_REWARD_ROLES || "")
  .split(",")
  .map((entry) => {
    const [levelRaw, roleIdRaw] = String(entry || "").split(":");
    const level = Number.parseInt(levelRaw, 10);
    const roleId = String(roleIdRaw || "").trim();
    if (!Number.isSafeInteger(level) || level < 1 || !roleId) return null;
    return { level, roleId };
  })
  .filter(Boolean)
  .sort((a, b) => a.level - b.level);
const SLASH_COMMAND_ALLOWED_ROLE_IDS = SERVER_CONFIG.roles.slashCommandAllowed;
const ORDER_COMMAND_EXTRA_ALLOWED_ROLE_IDS = SERVER_CONFIG.roles.orderCommandExtraAllowed;
const CLAIM_COMMAND_EXTRA_ALLOWED_ROLE_IDS = [...TICKET_ALERT_ROLE_IDS, SELLER_ROLE_ID].filter(Boolean);
const PAYMENT_COMMAND_EXTRA_ALLOWED_ROLE_IDS = [SELLER_ROLE_ID].filter(Boolean);
const REMIND_COMMAND_EXTRA_ALLOWED_ROLE_IDS = [SELLER_ROLE_ID].filter(Boolean);
const PUBLIC_SLASH_COMMAND_NAMES = new Set([
  "leaderboard",
  "level",
  "invites",
  "serverinfo",
  "guessnumber",
  "image",
  "help",
  "ping",
  "uptime",
  "botinfo",
  "daily",
  "balance",
  "stock",
  "give",
  "adopt",
  "feed",
  "work",
  "vouch",
  "check-waitlist"
]);
const ORDERING_EXTRA_ROLE_COMMAND_NAMES = new Set(["order", "payment", "payinfo", "claim", "remind"]);
const TICKET_CONTROL_SLASH_COMMAND_NAMES = new Set(["remind", "revision", "ticketclose"]);
const INTERACTIVE_REFRESH_MS = 5 * 60 * 1000;
const COUNTING_CHANNEL_ID = SERVER_CONFIG.channels.counting;
const COUNTING_SUCCESS_REACTION = "<:haa_cherry:1500235815098388672>";
const MEMBER_COUNT_VOICE_CHANNEL_ID = SERVER_CONFIG.channels.memberCountVoice;
const MEMBER_COUNT_VOICE_CHANNEL_REFRESH_MS = 10 * 60 * 1000;
const MEMBER_JOIN_PING_CHANNEL_IDS = SERVER_CONFIG.channels.memberJoinPing;
const MEMBER_JOIN_PING_DELETE_AFTER_MS = 5 * 1000;
const LEVEL_NOTIFICATION_DELETE_AFTER_MS = 30 * 1000;
const BLANK_AUTORESPONSE_COMMAND = ".blank";
const BLANK_MESSAGE_CONTENT = Array.from({ length: 75 }, () => "\u2800").join("\n");
const DIVIDER_AUTORESPONSE_COMMAND = ".div";
const DIVIDER_IMAGE_PATH = path.join(__dirname, "src", "assets", "divider.png");
const MESSAGE_COUNT_CHANNEL_LAYOUTS = new Map([
  [SERVER_CONFIG.channels.itemVouchCount, "♡﹒ιteɱ．．voυcᏂes．"],
  [SERVER_CONFIG.channels.ugcVouchCount, "♡﹒υɢc．．voυcᏂes．"],
  [SERVER_CONFIG.channels.reviewCount, "﹕♡﹒reviews﹒"],
  [SERVER_CONFIG.channels.proofLogCount, "♡﹒proof．．log．"]
].filter(([channelId]) => Boolean(channelId)));
const AFK_REASON_MAX_LENGTH = 300;
function parseCountingNumber(content) {
  const trimmed = String(content || "").trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed)) return null;
  return parsed;
}

function computeSlashCommandsDigest(commandsBody) {
  const serialized = JSON.stringify(Array.isArray(commandsBody) ? commandsBody : []);
  return crypto.createHash("sha256").update(serialized).digest("hex").slice(0, 24);
}

function isActiveXpBonusChannel(channel) {
  if (!channel) return false;
  if (ACTIVE_XP_BONUS_CHANNEL_IDS.has(channel.id)) return true;
  return /(event|events|chat|general|lounge|talk)/i.test(String(channel.name || ""));
}

function buildLevelUpEmbed(user, levelEvent) {
  const safeLevel = Math.max(1, Number.parseInt(levelEvent?.level, 10) || 1);
  const xpIntoLevel = Math.max(0, Number.parseInt(levelEvent?.xpIntoLevel, 10) || 0);
  const xpForNextLevel = Math.max(1, Number.parseInt(levelEvent?.xpForNextLevel, 10) || 1);

  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(EMBED_COPY.core.levelUp({ user, safeLevel, xpIntoLevel, xpForNextLevel }));
}

function buildMemberDiaryRoleButtonRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(MEMBER_DIARY_ROLE_BUTTON_ID)
      .setLabel("get diary role")
      .setStyle(ButtonStyle.Secondary)
      .setEmoji({ id: "1480928818041458792", name: "clingfy_dns" })
  );
}

function buildStreakOngoingEmbed(user, streakCount) {
  const safeStreak = Math.max(1, Number.parseInt(streakCount, 10) || 1);
  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(EMBED_COPY.core.streakOngoing({ user, safeStreak }));
}

function scheduleTemporaryMessageDeletion(message, delayMs) {
  const safeDelay = Number.parseInt(delayMs, 10);
  if (!message?.delete || !Number.isSafeInteger(safeDelay) || safeDelay <= 0) return;

  setTimeout(() => {
    message.delete().catch(() => null);
  }, safeDelay);
}

async function syncLevelRewardRoles(member, level) {
  if (!member || !Array.isArray(LEVEL_REWARD_ROLES) || LEVEL_REWARD_ROLES.length === 0) return;

  const currentLevel = Number.parseInt(level, 10);
  if (!Number.isSafeInteger(currentLevel) || currentLevel < 1) return;

  const reachedRewards = LEVEL_REWARD_ROLES.filter((entry) => currentLevel >= entry.level);
  const highestReachedReward = reachedRewards.length ? reachedRewards[reachedRewards.length - 1] : null;
  const keepRoleId = String(highestReachedReward?.roleId || "").trim() || null;
  const configuredRewardRoleIds = [
    ...new Set(LEVEL_REWARD_ROLES.map((entry) => String(entry?.roleId || "").trim()).filter(Boolean))
  ];

  if (keepRoleId && !member.roles.cache.has(keepRoleId)) {
    await member.roles
      .add(keepRoleId, `Level reward granted at level ${highestReachedReward.level}`)
      .catch(() => null);
  }

  for (const roleId of configuredRewardRoleIds) {
    if (!member.roles.cache.has(roleId)) continue;
    if (keepRoleId && roleId === keepRoleId) continue;

    await member.roles
      .remove(
        roleId,
        keepRoleId
          ? `Removed lower level reward role; highest reward is level ${highestReachedReward.level}`
          : "Removed level reward role; member no longer meets requirement"
      )
      .catch(() => null);
  }
}

async function normalizeExistingLevelRewardRoles(client) {
  if (!client || !Array.isArray(LEVEL_REWARD_ROLES) || LEVEL_REWARD_ROLES.length === 0) return;

  const configuredRewards = LEVEL_REWARD_ROLES
    .map((entry) => ({
      level: Number.parseInt(entry?.level, 10),
      roleId: String(entry?.roleId || "").trim()
    }))
    .filter((entry) => Number.isSafeInteger(entry.level) && entry.level > 0 && entry.roleId)
    .sort((a, b) => a.level - b.level);
  if (!configuredRewards.length) return;

  const configuredRoleIds = configuredRewards.map((entry) => entry.roleId);
  const levelByRoleId = new Map(configuredRewards.map((entry) => [entry.roleId, entry.level]));
  const targetGuilds = guildId
    ? [client.guilds.cache.get(guildId)].filter(Boolean)
    : Array.from(client.guilds.cache.values());

  let touchedMembers = 0;

  for (const guild of targetGuilds) {
    const members = await guild.members.fetch().catch(() => null);
    if (!members) continue;

    for (const member of members.values()) {
      if (member.user?.bot) continue;

      const assignedLevelRoles = configuredRoleIds.filter((roleId) => member.roles.cache.has(roleId));
      if (assignedLevelRoles.length <= 1) continue;

      const keepRoleId = assignedLevelRoles.reduce((bestRoleId, candidateRoleId) => {
        const bestLevel = Number(levelByRoleId.get(bestRoleId) || 0);
        const candidateLevel = Number(levelByRoleId.get(candidateRoleId) || 0);
        return candidateLevel > bestLevel ? candidateRoleId : bestRoleId;
      }, assignedLevelRoles[0]);

      const rolesToRemove = assignedLevelRoles.filter((roleId) => roleId !== keepRoleId);
      if (!rolesToRemove.length) continue;

      await member.roles
        .remove(rolesToRemove, `Normalize stacked level reward roles; keeping highest level ${levelByRoleId.get(keepRoleId)}`)
        .catch(() => null);
      touchedMembers += 1;
    }
  }

  if (touchedMembers > 0) {
    console.log(`[LevelRoles] Normalized stacked level roles for ${touchedMembers} member(s).`);
  }
}

function isOpenCategoryTicketChannel(channel) {
  if (!channel?.isTextBased?.()) return false;
  if (channel.type !== ChannelType.GuildText) return false;
  if (!CATEGORY_TICKET_PARENT_IDS.has(String(channel.parentId || ""))) return false;
  const channelName = String(channel.name || "").trim().toLowerCase();
  if (channelName.startsWith("closed-")) return false;
  return /owner:\d{17,20}/.test(String(channel.topic || "")) || isRecognizedTicketChannelName(channelName);
}

function isOpenThreadTicketChannelByName(channel) {
  if (!channel?.isThread?.()) return false;
  if (channel.archived) return false;
  return isRecognizedTicketChannelName(channel?.name);
}

function getCategoryTicketTypeByParentId(parentId) {
  const normalizedParentId = String(parentId || "").trim();
  if (normalizedParentId === COMMS_TICKET_CATEGORY_ID) return TICKET_TYPE_UGC;
  if (normalizedParentId === HELP_TICKET_CATEGORY_ID) return TICKET_TYPE_SUPPORT;
  return null;
}

function resolveCategoryTicketTypeForChannel(client, channel) {
  const metaType = String(client?.ticketMetaByChannel?.get?.(channel?.id)?.ticketType || "")
    .trim()
    .toLowerCase();
  if (CATEGORY_TICKET_TYPE_VALUES.includes(metaType)) {
    return metaType;
  }

  const flowType = String(client?.ticketFlowByChannel?.get?.(channel?.id)?.selectedForm || "")
    .trim()
    .toLowerCase();
  if (CATEGORY_TICKET_TYPE_VALUES.includes(flowType)) {
    return flowType;
  }

  const parentType = getCategoryTicketTypeByParentId(channel?.parentId);
  if (parentType) return parentType;

  return parseTicketChannelName(channel?.name)?.ticketType || null;
}

function extractTicketSequenceNumber(channel, ticketType = null) {
  return extractTicketSequenceNumberFromName(channel?.name, ticketType);
}

function getHighestExistingTicketNumberForType(client, ticketTargets, ticketType) {
  const channels = Array.isArray(ticketTargets) ? ticketTargets : Array.from(ticketTargets || []);
  let highestNumber = 0;
  const targetScope = getTicketCounterScope(ticketType);

  for (const channel of channels) {
    const channelTicketType = resolveCategoryTicketTypeForChannel(client, channel);
    if (getTicketCounterScope(channelTicketType) !== targetScope) continue;
    const ticketNumber = extractTicketSequenceNumber(channel, channelTicketType);
    if (ticketNumber > highestNumber) {
      highestNumber = ticketNumber;
    }
  }

  return highestNumber;
}

async function collectOpenTicketTargetsForGuild(client, guild) {
  const ticketTargets = new Map();

  const guildChannels = await guild.channels.fetch().catch(() => null);
  if (guildChannels) {
    for (const channel of guildChannels.values()) {
      if (isOpenCategoryTicketChannel(channel)) {
        ticketTargets.set(channel.id, channel);
      }
    }
  }

  const threadConfig = threadTicketConfigModule.getThreadTicketConfig(client, guild.id);
  if (threadConfig?.threadParentChannelId) {
    const threadParent =
      guild.channels.cache.get(threadConfig.threadParentChannelId) ||
      (await guild.channels.fetch(threadConfig.threadParentChannelId).catch(() => null));

    const activeThreadResult = await threadParent?.threads?.fetchActive?.().catch(() => null);
    for (const thread of activeThreadResult?.threads?.values() || []) {
      if (isOpenThreadTicketChannelByName(thread)) {
        ticketTargets.set(thread.id, thread);
      }
    }
  }

  return ticketTargets;
}

async function syncOpenCategoryTicketPermissions(client) {
  const targetGuilds = guildId
    ? [client.guilds.cache.get(guildId)].filter(Boolean)
    : Array.from(client.guilds.cache.values());
  let checkedCount = 0;
  let updatedCount = 0;

  for (const guild of targetGuilds) {
    const ticketTargets = await collectOpenTicketTargetsForGuild(client, guild);
    for (const channel of ticketTargets.values()) {
      if (channel.type !== ChannelType.GuildText) continue;
      checkedCount += 1;

      const result = await syncExistingTicketChannelPermissions(
        channel,
        guild.roles.everyone.id
      ).catch((error) => {
        console.warn(
          `[TicketPermissions] Failed to sync ${channel.id}:`,
          error?.message || error
        );
        return null;
      });

      if (result?.changed) updatedCount += 1;
    }
  }

  if (checkedCount > 0) {
    console.log(
      `[TicketPermissions] Checked ${checkedCount} open ticket channel(s); updated ${updatedCount}.`
    );
  }
}

function setTicketFlowAsTosAccepted(client, channelId, ownerId = null) {
  client.ticketTosAcceptedChannels.add(channelId);
  client.ticketFlowByChannel.set(channelId, {
    stage: "completed",
    ownerId: ownerId || null,
    selectedForm: null
  });
  client.tosProcessedChannels.add(channelId);
}

async function bootstrapTicketTosAcceptanceState(client) {
  const targetGuilds = guildId
    ? [client.guilds.cache.get(guildId)].filter(Boolean)
    : Array.from(client.guilds.cache.values());

  for (const guild of targetGuilds) {
    const ticketTargets = await collectOpenTicketTargetsForGuild(client, guild);

    for (const ticketType of [TICKET_TYPE_UGC, TICKET_TYPE_DISCORD_SERVICES, TICKET_TYPE_SUPPORT]) {
      const highestExistingTicketNumber = getHighestExistingTicketNumberForType(client, ticketTargets.values(), ticketType);
      if (highestExistingTicketNumber > 0) {
        await setTicketCounterAtLeast(guild.id, highestExistingTicketNumber, getTicketCounterScope(ticketType)).catch(() => null);
      }
    }

    const highestExistingThreadTicketNumber = Math.max(
      0,
      ...Array.from(ticketTargets.values(), (channel) => (channel?.isThread?.() ? extractTicketSequenceNumber(channel) : 0))
    );
    if (highestExistingThreadTicketNumber > 0) {
      await setTicketCounterAtLeast(guild.id, highestExistingThreadTicketNumber).catch(() => null);
    }

    const migrationKey = `ticket_tos_acceptance_migration_v1:${guild.id}`;
    const migrationDone = (await hasStartupNoticeBeenSent(migrationKey)) === true;

    if (!migrationDone) {
      let migratedCount = 0;
      for (const channel of ticketTargets.values()) {
        const existingFlow = client.ticketFlowByChannel.get(channel.id) || null;
        const ownerId = getTicketOwnerIdFromRuntimeState(client, channel, existingFlow);
        const accepted = await upsertTicketTosAcceptance({
          guildId: guild.id,
          channelId: channel.id,
          ownerId,
          acceptedByUserId: ownerId
        });
        if (accepted) {
          migratedCount += 1;
        }
        setTicketFlowAsTosAccepted(client, channel.id, ownerId);
      }

      await markStartupNoticeSent(migrationKey, {
        guildId: guild.id,
        migratedCount,
        migratedAtMs: Date.now()
      }).catch(() => null);

      continue;
    }

    const acceptedIds = await loadTicketTosAcceptedChannelIds(Array.from(ticketTargets.keys()));
    for (const channel of ticketTargets.values()) {
      if (!acceptedIds.has(channel.id)) continue;
      const existingFlow = client.ticketFlowByChannel.get(channel.id) || null;
      const ownerId = getTicketOwnerIdFromRuntimeState(client, channel, existingFlow);
      setTicketFlowAsTosAccepted(client, channel.id, ownerId);
    }
  }
}

function getInviteCacheStore(client) {
  if (!(client.inviteCacheByGuild instanceof Map)) {
    client.inviteCacheByGuild = new Map();
  }
  return client.inviteCacheByGuild;
}

function normalizeInviteSnapshotEntry(invite) {
  const code = String(invite?.code || "").trim();
  if (!code) return null;

  const inviterId = String(invite?.inviterId || invite?.inviter?.id || "").trim() || null;

  return {
    code,
    uses: Math.max(0, Number.parseInt(invite?.uses, 10) || 0),
    inviterId,
    inviterTag: invite?.inviter?.tag || null
  };
}

async function fetchGuildInviteSnapshot(guild) {
  if (!guild?.invites?.fetch) return new Map();

  const invites = await guild.invites.fetch().catch(() => null);
  const snapshot = new Map();
  if (!invites?.size) return snapshot;

  for (const invite of invites.values()) {
    const normalized = normalizeInviteSnapshotEntry(invite);
    if (!normalized) continue;
    snapshot.set(normalized.code, normalized);
  }

  return snapshot;
}

function detectUsedInvite(previousSnapshot, currentSnapshot) {
  if (!(currentSnapshot instanceof Map) || currentSnapshot.size === 0) return null;

  let picked = null;
  let highestDelta = 0;
  for (const [code, current] of currentSnapshot.entries()) {
    const previousUses = Number.parseInt(previousSnapshot?.get(code)?.uses, 10) || 0;
    const currentUses = Number.parseInt(current?.uses, 10) || 0;
    const delta = currentUses - previousUses;

    if (delta > highestDelta) {
      highestDelta = delta;
      picked = current;
      continue;
    }

    if (delta === highestDelta && delta > 0 && picked && currentUses > (picked.uses || 0)) {
      picked = current;
    }
  }

  return highestDelta > 0 ? picked : null;
}

function looksLikeRandomUsername(username) {
  const normalized = String(username || "").toLowerCase().trim();
  if (normalized.length < 6) return false;
  if (!/^[a-z0-9._-]+$/.test(normalized)) return false;

  const digits = (normalized.match(/\d/g) || []).length;
  const vowels = (normalized.match(/[aeiou]/g) || []).length;
  const letters = (normalized.match(/[a-z]/g) || []).length;

  const heavyDigits = digits >= 4 && digits / normalized.length >= 0.35;
  const lowVowels = letters >= 6 && vowels <= 1;
  return heavyDigits || lowVowels;
}

function evaluateAltRisk(user) {
  const createdAtMs = Number(user?.createdTimestamp) || 0;
  const nowMs = Date.now();
  const accountAgeMs = createdAtMs > 0 ? Math.max(0, nowMs - createdAtMs) : 0;
  const reasons = [];
  let score = 0;

  if (accountAgeMs > 0 && accountAgeMs <= INVITE_ALT_VERY_NEW_AGE_MS) {
    reasons.push("very new account");
    score += 3;
  } else if (accountAgeMs > 0 && accountAgeMs <= INVITE_ALT_ACCOUNT_MAX_AGE_MS) {
    reasons.push("new account");
    score += 2;
  }

  if (!user?.avatar) {
    reasons.push("no custom avatar");
    score += 2;
  }

  if (looksLikeRandomUsername(user?.username)) {
    reasons.push("random username pattern");
    score += 2;
  }

  return {
    accountAgeMs,
    score,
    reasons,
    suspected: score >= 3
  };
}

function classifyInviteJoin({ member, inviterId, previousAttribution }) {
  const reasons = [];
  const alt = evaluateAltRisk(member?.user);

  if (!inviterId) {
    return {
      joinKind: "unknown",
      reasons: ["invite not detected"],
      accountAgeMs: alt.accountAgeMs,
      altReasons: alt.reasons
    };
  }

  if (inviterId === member.id) {
    reasons.push("self-invite detected");
    return {
      joinKind: "fake",
      reasons,
      accountAgeMs: alt.accountAgeMs,
      altReasons: alt.reasons
    };
  }

  const rejoinedQuickly =
    previousAttribution?.inviterId === inviterId &&
    previousAttribution?.currentlyInGuild === false &&
    Number(previousAttribution?.lastLeaveAtMs) > 0 &&
    Date.now() - Number(previousAttribution.lastLeaveAtMs) <= INVITE_REJOIN_ABUSE_WINDOW_MS;

  if (rejoinedQuickly) {
    reasons.push("rapid leave/rejoin pattern");
    return {
      joinKind: "fake",
      reasons,
      accountAgeMs: alt.accountAgeMs,
      altReasons: alt.reasons
    };
  }

  if (alt.suspected) {
    return {
      joinKind: "suspected_alt",
      reasons: alt.reasons,
      accountAgeMs: alt.accountAgeMs,
      altReasons: alt.reasons
    };
  }

  return {
    joinKind: "real",
    reasons,
    accountAgeMs: alt.accountAgeMs,
    altReasons: alt.reasons
  };
}

function formatAccountAge(accountAgeMs) {
  const safeMs = Math.max(0, Number.parseInt(accountAgeMs, 10) || 0);
  if (safeMs <= 0) return "unknown";
  const days = Math.floor(safeMs / (24 * 60 * 60 * 1000));
  if (days >= 1) return `${days}d`;
  const hours = Math.floor(safeMs / (60 * 60 * 1000));
  if (hours >= 1) return `${hours}h`;
  const minutes = Math.floor(safeMs / (60 * 1000));
  return `${Math.max(1, minutes)}m`;
}

function buildInviteJoinEmbed({ member, inviterId, inviteCode, joinKind, inviterStats, reasons, accountAgeMs }) {
  const joinTypeLabel =
    joinKind === "real"
      ? "real"
      : joinKind === "suspected_alt"
        ? "suspected alt"
        : joinKind === "fake"
          ? "fake"
          : "unknown";

  const inviteCodeText = inviteCode ? `\`${inviteCode}\`` : "unknown";
  const inviterText = inviterId ? `<@${inviterId}>` : "unknown";
  const reasonsText = Array.isArray(reasons) && reasons.length > 0 ? reasons.join(", ") : "none";

  const stats = inviterStats || {
    totalInvites: 0,
    realInvites: 0,
    fakeInvites: 0,
    leftInvites: 0
  };

  return new EmbedBuilder().setColor(0xffedfa).setDescription(
    `<a:dns_bnsify:1490186330150277160>  ︵﹒ <:dns_bnsify:1476592669697507338> __**new member joined!**__   <:dns_bow_bnsify:1480915298293911593><:dns_bow_bnsify:1480915304661123145>\n` +
      `<a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798>\n\n` +
      `<:dns_bnsify:1476592669697507338> ♡ member: ${member}\n` +
      `<:dns_bnsify:1476592669697507338> ♡ invited by: ${inviterText}\n` +
      `<:dns_bnsify:1476592669697507338> ♡ invite used: ${inviteCodeText}\n` +
      `<:dns_bnsify:1476592669697507338> ♡ type: **${joinTypeLabel}**\n` +
      `<:dns_bnsify:1476592669697507338> ♡ account age: **${formatAccountAge(accountAgeMs)}**\n` +
      `<:dns_bnsify:1476592669697507338> ♡ notes: ${reasonsText}\n\n` +
      `<:dns_bnsify:1476592669697507338> ♡ inviter stats — total: **${stats.totalInvites}**  real: **${stats.realInvites}**\n` +
      `<:dns_bnsify:1476592669697507338> ♡ fake: **${stats.fakeInvites}**  left: **${stats.leftInvites}**`
  );
}

async function initializeInviteCacheForGuild(client, guild) {
  const snapshot = await fetchGuildInviteSnapshot(guild);
  getInviteCacheStore(client).set(guild.id, snapshot);
}

async function initializeInviteCaches(client) {
  const targetGuilds = [];
  if (guildId) {
    const guild = client.guilds.cache.get(guildId) || (await client.guilds.fetch(guildId).catch(() => null));
    if (guild) targetGuilds.push(guild);
  } else {
    targetGuilds.push(...client.guilds.cache.values());
  }

  for (const guild of targetGuilds) {
    await initializeInviteCacheForGuild(client, guild).catch(() => null);
  }
}

function queueInviteJoinProcessing(client, guildIdForQueue, task) {
  if (!(client.inviteJoinTasksByGuild instanceof Map)) {
    client.inviteJoinTasksByGuild = new Map();
  }

  const queueKey = String(guildIdForQueue || "").trim();
  if (!queueKey) return Promise.resolve().then(task);

  const previous = client.inviteJoinTasksByGuild.get(queueKey) || Promise.resolve();
  const next = previous
    .catch(() => null)
    .then(task)
    .finally(() => {
      if (client.inviteJoinTasksByGuild.get(queueKey) === next) {
        client.inviteJoinTasksByGuild.delete(queueKey);
      }
    });

  client.inviteJoinTasksByGuild.set(queueKey, next);
  return next;
}

async function processInviteJoinTracking(member, client) {
  if (!member?.guild) return;

  const cacheStore = getInviteCacheStore(client);
  const previousSnapshot = cacheStore.get(member.guild.id) || new Map();
  const currentSnapshot = await fetchGuildInviteSnapshot(member.guild);
  cacheStore.set(member.guild.id, currentSnapshot);

  const usedInvite = detectUsedInvite(previousSnapshot, currentSnapshot);
  const previousAttribution = await getInviteMemberJoin(member.guild.id, member.id).catch(() => null);

  const classification = classifyInviteJoin({
    member,
    inviterId: usedInvite?.inviterId || null,
    previousAttribution
  });

  const registered = await registerInviteJoin({
    guildId: member.guild.id,
    memberId: member.id,
    inviterId: usedInvite?.inviterId || null,
    inviteCode: usedInvite?.code || null,
    joinKind: classification.joinKind,
    joinedAtMs: Date.now()
  }).catch(() => null);

  const inviterId = usedInvite?.inviterId || null;
  const inviterStats = registered?.inviterStats || (inviterId ? await getInviteStats(member.guild.id, inviterId) : null);

  const logChannel =
    member.guild.channels.cache.get(INVITE_LOG_CHANNEL_ID) ||
    (await member.guild.channels.fetch(INVITE_LOG_CHANNEL_ID).catch(() => null));
  if (!logChannel?.isTextBased()) return;

  const joinEmbed = buildInviteJoinEmbed({
    member,
    inviterId,
    inviteCode: usedInvite?.code || null,
    joinKind: classification.joinKind,
    inviterStats,
    reasons: classification.reasons,
    accountAgeMs: classification.accountAgeMs
  });

  await logChannel
    .send({
      content: `_  _     ཾ     ༷  <:000:1480915559691452607><:000:1480915567744520273> · ${member} ݂`,
      embeds: [joinEmbed],
      allowedMentions: {
        users: [member.id, inviterId].filter(Boolean),
        roles: [],
        repliedUser: false
      }
    })
    .catch(() => null);
}

async function loadCountingStateFromDatabase(client) {
  if (client.countingStateLoaded) return;
  const restored = await loadCountingStateMap();
  client.countingState = restored instanceof Map ? restored : new Map();
  client.countingStateLoaded = true;
}

async function saveCountingStateToDatabase(client, channelId) {
  const state = client.countingState?.get(channelId);
  if (!state) return;
  await upsertCountingState(channelId, state);
}

function buildMessageCountChannelName(prefix, count) {
  const layout =
    typeof prefix === "string"
      ? { prefix, padLength: 0, countMode: "all" }
      : {
          prefix: String(prefix?.prefix || "").trim(),
          padLength: Number.isSafeInteger(prefix?.padLength) && prefix.padLength > 0 ? prefix.padLength : 0,
          countMode: prefix?.countMode === "vouch" ? "vouch" : "all"
        };
  const safeCount = Number.isSafeInteger(count) && count >= 0 ? count : 0;

  if (layout.countMode === "vouch") {
    return buildVouchCounterChannelName(
      {
        channelNamePrefix: layout.prefix,
        counterPadLength: layout.padLength
      },
      safeCount
    );
  }

  const countText = layout.padLength > 0 ? String(safeCount).padStart(layout.padLength, "0") : String(safeCount);
  return `${layout.prefix}${countText}`;
}

function getTrackedChannelLayout(channelId) {
  const layout = MESSAGE_COUNT_CHANNEL_LAYOUTS.get(channelId);
  if (!layout) return null;

  if (typeof layout === "string") {
    return {
      prefix: layout,
      padLength: 0,
      countMode: "all"
    };
  }

  return {
    prefix: String(layout.prefix || "").trim(),
    padLength: Number.isSafeInteger(layout.padLength) && layout.padLength > 0 ? layout.padLength : 0,
    countMode: layout.countMode === "vouch" ? "vouch" : "all"
  };
}

function shouldCountTrackedChannelMessage(message, layout) {
  if (!layout) return false;
  if (layout.countMode !== "vouch") return true;
  return isCountedVouchMessage(message);
}

function ensureTrackedChannelCounterOverrideMap(client) {
  if (!(client.trackedChannelCounterOverrides instanceof Map)) {
    client.trackedChannelCounterOverrides = new Map();
  }

  return client.trackedChannelCounterOverrides;
}

function getTrackedChannelCounterOverride(client, channelId) {
  const overrides = ensureTrackedChannelCounterOverrideMap(client);
  const count = overrides.get(channelId);
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
}

async function setTrackedChannelCounterOverride(client, channelId, count) {
  const overrides = ensureTrackedChannelCounterOverrideMap(client);
  const normalizedCount = Number.parseInt(count, 10);
  if (!Number.isSafeInteger(normalizedCount) || normalizedCount < 0) return false;

  overrides.set(channelId, normalizedCount);
  if (client.messageCountCache instanceof Map) {
    client.messageCountCache.set(channelId, normalizedCount);
  }

  const saved = await upsertTrackedChannelCounterOverride(channelId, normalizedCount);
  if (!saved) return false;

  return true;
}

async function countTrackedChannelMessages(channel, layout) {
  if (!layout || layout.countMode !== "vouch") {
    return countChannelMessages(channel);
  }

  let total = 0;
  let before = null;

  while (true) {
    const batch = await channel.messages
      .fetch(before ? { limit: 100, before } : { limit: 100 })
      .catch(() => null);

    if (!batch || batch.size === 0) break;

    for (const message of batch.values()) {
      if (shouldCountTrackedChannelMessage(message, layout)) {
        total += 1;
      }
    }

    if (batch.size < 100) break;

    const oldestMessage = batch.last();
    if (!oldestMessage?.id) break;
    before = oldestMessage.id;
  }

  return total;
}

async function countChannelMessages(channel) {
  let total = 0;
  let before = null;

  while (true) {
    const batch = await channel.messages
      .fetch(before ? { limit: 100, before } : { limit: 100 })
      .catch(() => null);

    if (!batch || batch.size === 0) break;

    total += batch.size;

    if (batch.size < 100) break;

    const oldestMessage = batch.last();
    if (!oldestMessage?.id) break;
    before = oldestMessage.id;
  }

  return total;
}

async function syncMessageCountChannelName(client, channelId, { forceRecount = false } = {}) {
  const layout = getTrackedChannelLayout(channelId);
  if (!layout) return;

  if (!(client.messageCountSyncTasks instanceof Map)) {
    client.messageCountSyncTasks = new Map();
  }
  if (!(client.messageCountCache instanceof Map)) {
    client.messageCountCache = new Map();
  }
  if (!(client.messageCountDirtyChannels instanceof Set)) {
    client.messageCountDirtyChannels = new Set();
  }

  const runningTask = client.messageCountSyncTasks.get(channelId) || null;
  if (runningTask) {
    if (!forceRecount) {
      client.messageCountDirtyChannels.add(channelId);
      return runningTask;
    }
    await runningTask.catch(() => null);
  }

  const nextTask = Promise.resolve()
    .then(async () => {
      const channel =
        client.channels.cache.get(channelId) ||
        (await client.channels.fetch(channelId).catch(() => null));

      if (!channel?.isTextBased?.() || typeof channel.setName !== "function") return;

      let cachedCount = client.messageCountCache.get(channelId);
      const storedOverride = layout.countMode === "vouch" ? getTrackedChannelCounterOverride(client, channelId) : null;

      if (forceRecount) {
        cachedCount = await countTrackedChannelMessages(channel, layout);
        if (!Number.isSafeInteger(cachedCount) || cachedCount < 0) return;
        client.messageCountCache.set(channelId, cachedCount);
        if (layout.countMode === "vouch") {
          await setTrackedChannelCounterOverride(client, channelId, cachedCount).catch(() => null);
        }
      } else if (Number.isSafeInteger(storedOverride) && storedOverride >= 0) {
        cachedCount = storedOverride;
        client.messageCountCache.set(channelId, cachedCount);
      } else if (!Number.isSafeInteger(cachedCount) || cachedCount < 0) {
        cachedCount = await countTrackedChannelMessages(channel, layout);
        if (!Number.isSafeInteger(cachedCount) || cachedCount < 0) return;
        client.messageCountCache.set(channelId, cachedCount);
        if (layout.countMode === "vouch") {
          await setTrackedChannelCounterOverride(client, channelId, cachedCount).catch(() => null);
        }
      }

      const targetName = buildMessageCountChannelName(layout, cachedCount);
      if (channel.name === targetName) return;

      await channel.setName(targetName, "Auto-sync channel message count").catch(() => null);
    })
    .finally(() => {
      if (client.messageCountSyncTasks.get(channelId) === nextTask) {
        client.messageCountSyncTasks.delete(channelId);
      }

      if (client.messageCountDirtyChannels.has(channelId)) {
        client.messageCountDirtyChannels.delete(channelId);
        syncMessageCountChannelName(client, channelId).catch(() => null);
      }
    });

  client.messageCountSyncTasks.set(channelId, nextTask);
  return nextTask;
}

async function loadAutoResponsesFromDatabase(client) {
  if (client.autoResponsesLoaded) return;
  const restored = await loadAutoResponsesByGuild();
  client.autoResponses = restored instanceof Map ? restored : new Map();
  client.autoResponsesLoaded = true;
}

async function loadTrackedChannelCounterOverridesFromDatabase(client) {
  const restored = await loadTrackedChannelCounterOverrides();
  client.trackedChannelCounterOverrides = restored instanceof Map ? restored : new Map();
}

async function loadThreadTicketConfigsFromDatabase(client) {
  const restored = await loadThreadTicketConfigsByGuild();
  client.threadTicketConfigs = restored instanceof Map ? restored : new Map();
}

function buildStickyMessageRows(buttons) {
  if (!Array.isArray(buttons) || buttons.length === 0) return [];

  const rows = [];
  for (let i = 0; i < buttons.length; i += 5) {
    const chunk = buttons.slice(i, i + 5);
    const row = new ActionRowBuilder();

    for (const button of chunk) {
      const linkButton = new ButtonBuilder()
        .setLabel(String(button.label || "Open").slice(0, 80))
        .setStyle(ButtonStyle.Link)
        .setURL(String(button.url || "https://discord.com"));

      if (button.emoji) {
        const emojiString = String(button.emoji || "").trim();
        const customMatch = emojiString.match(/^<a?:[a-zA-Z0-9_]+:(\d{17,20})>$/);
        if (customMatch) {
          linkButton.setEmoji({ id: customMatch[1] });
        } else {
          linkButton.setEmoji(emojiString);
        }
      }

      row.addComponents(linkButton);
    }

    rows.push(row);
  }

  return rows;
}

function normalizeStickyMode(value) {
  return String(value || "").trim().toLowerCase() === "embed" ? "embed" : "raw";
}

function getStickyRoleMentionIds(content) {
  return [
    ...new Set(
      Array.from(String(content || "").matchAll(/<@&(\d{17,20})>/g), (match) => match[1])
    )
  ];
}

function buildStickySendPayload(config) {
  const content = String(config?.content || "");
  const mode = normalizeStickyMode(config?.mode);
  const roleIds = getStickyRoleMentionIds(content);
  const components = buildStickyMessageRows(config?.buttons);
  const stickyEmbed = new EmbedBuilder().setColor(0xffedfa).setDescription(content);
  const payload =
    mode === "embed"
      ? {
          embeds: [stickyEmbed],
          components
        }
      : {
          content,
          components
        };

  const mediaData = String(config?.media?.data || "").trim();
  if (mediaData) {
    const mediaBuffer = Buffer.from(mediaData, "base64");
    const mediaFilename = path.basename(String(config?.media?.filename || "sticky-image.png")).slice(0, 200);
    if (mediaBuffer.length && mediaFilename) {
      payload.files = [new AttachmentBuilder(mediaBuffer, { name: mediaFilename })];
      if (mode === "embed") stickyEmbed.setImage(`attachment://${mediaFilename}`);
    }
  }

  if (typeof config?.pingRoles === "boolean") {
    payload.allowedMentions = {
      parse: [],
      roles: config.pingRoles ? roleIds : [],
      users: [],
      repliedUser: false
    };

    if (mode === "embed" && config.pingRoles && roleIds.length) {
      payload.content = roleIds.map((roleId) => `<@&${roleId}>`).join(" ");
    }
  }

  return payload;
}

function interactionMemberHasRole(interaction, roleId) {
  const memberRoles = interaction?.member?.roles;
  if (!memberRoles || !roleId) return false;
  if (Array.isArray(memberRoles)) return memberRoles.includes(roleId);
  if (memberRoles.cache?.has) return memberRoles.cache.has(roleId);
  return false;
}

function canUseTicketControls(interaction) {
  return TICKET_CONTROL_ROLE_IDS.some((roleId) => interactionMemberHasRole(interaction, roleId));
}

async function loadStickyMessagesFromDatabase(client) {
  if (client.stickyMessagesLoaded) return;
  const restored = await loadStickyMessagesByGuild();
  client.stickyMessages = restored instanceof Map ? restored : new Map();
  client.stickyMessagesLoaded = true;
}

async function refreshStickyMessageForChannel(client, channel) {
  if (!channel?.guild?.id || !channel?.id) return;
  if (!client.stickyMessagesLoaded) {
    await loadStickyMessagesFromDatabase(client);
  }

  const guildStickyMap = client.stickyMessages.get(channel.guild.id);
  const stickyConfig = guildStickyMap?.get(channel.id);
  if (!stickyConfig?.content) return;

  const lockKey = `${channel.guild.id}:${channel.id}`;
  const previousTask = client.stickyRefreshTasks.get(lockKey) || Promise.resolve();

  const nextTask = previousTask
    .catch(() => null)
    .then(async () => {
      const latestConfig = client.stickyMessages.get(channel.guild.id)?.get(channel.id);
      if (!latestConfig?.content) return;

      if (latestConfig.messageId) {
        const oldStickyMessage = await channel.messages.fetch(latestConfig.messageId).catch(() => null);
        if (oldStickyMessage) {
          await oldStickyMessage.delete().catch(() => null);
        }
      }

      const sentSticky = await channel.send(buildStickySendPayload(latestConfig)).catch(() => null);

      if (!sentSticky) return;

      latestConfig.messageId = sentSticky.id;
      await upsertStickyMessage(latestConfig);
    })
    .finally(() => {
      if (client.stickyRefreshTasks.get(lockKey) === nextTask) {
        client.stickyRefreshTasks.delete(lockKey);
      }
    });

  client.stickyRefreshTasks.set(lockKey, nextTask);
  await nextTask;
}

function getCountingState(client, channelId) {
  if (!client.countingState) client.countingState = new Map();
  const existing = client.countingState.get(channelId);
  if (existing) return existing;

  const initial = { nextNumber: 1, lastUserId: null };
  client.countingState.set(channelId, initial);
  return initial;
}

function normalizeAutoreactEmoji(rawEmoji) {
  const value = String(rawEmoji || "").trim();
  if (!value) return null;

  const customMatch = value.match(/^<a?:[a-zA-Z0-9_]+:(\d{17,20})>$/);
  if (customMatch) {
    return customMatch[1];
  }

  if (/\s/.test(value)) return null;
  return value;
}

function getAutoreactMatches(content, rulesMap) {
  const lower = String(content || "").toLowerCase();
  if (!lower) return [];

  const matched = [];
  for (const [trigger, emoji] of rulesMap) {
    if (!trigger || !emoji) continue;
    if (!lower.includes(trigger)) continue;
    if (!matched.includes(emoji)) matched.push(emoji);
  }
  return matched;
}

function getAutoreactRuleEmojis(rulesMap) {
  const emojis = [];
  for (const emoji of rulesMap.values()) {
    if (!emoji) continue;
    if (!emojis.includes(emoji)) emojis.push(emoji);
  }
  return emojis;
}

function collectMessageContentAndEmbedText(message) {
  const chunks = [];
  const plainContent = String(message?.content || "").trim();
  if (plainContent) chunks.push(plainContent);

  const embeds = Array.isArray(message?.embeds) ? message.embeds : [];
  for (const embed of embeds) {
    const title = String(embed?.title || "").trim();
    const description = String(embed?.description || "").trim();
    const authorName = String(embed?.author?.name || "").trim();
    const footerText = String(embed?.footer?.text || "").trim();

    if (title) chunks.push(title);
    if (description) chunks.push(description);
    if (authorName) chunks.push(authorName);

    const fields = Array.isArray(embed?.fields) ? embed.fields : [];
    for (const field of fields) {
      const fieldName = String(field?.name || "").trim();
      const fieldValue = String(field?.value || "").trim();
      if (fieldName) chunks.push(fieldName);
      if (fieldValue) chunks.push(fieldValue);
    }

    if (footerText) chunks.push(footerText);
  }

  return chunks.join("\n").trim();
}

function getGuildAfkMap(client, guildId) {
  if (!client.afkUsersByGuild) {
    client.afkUsersByGuild = new Map();
  }

  if (!client.afkUsersByGuild.has(guildId)) {
    client.afkUsersByGuild.set(guildId, new Map());
  }

  return client.afkUsersByGuild.get(guildId);
}

function buildAfkSetEmbed(user, reason) {
  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(
      `### <:dns_clingfy_emoji:1476592669697507338> afk __enabled__ ♡\n\n` +
        `<:dns_clingfy_emoji:1476592669697507338> user: ${user}\n` +
        `<:dns_clingfy_emoji:1476592669697507338> reason: ${reason}\n\n` +
        `<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildMemberDiaryRulesEmbed() {
  return new EmbedBuilder().setColor(0xffedfa).setDescription(MEMBER_DIARY_RULES_TEXT);
}

async function sendMemberDiaryRulesNoticeOnce(client) {
  const wasSent = await hasStartupNoticeBeenSent(MEMBER_DIARY_RULES_NOTICE_KEY);
  if (wasSent) return;

  const channel =
    client.channels.cache.get(MEMBER_DIARY_RULES_CHANNEL_ID) ||
    (await client.channels.fetch(MEMBER_DIARY_RULES_CHANNEL_ID).catch(() => null));
  if (!channel?.isTextBased()) return;

  const wasLocked = channel.locked ?? false;
  if (wasLocked && typeof channel.setLocked === "function") {
    await channel.setLocked(false).catch(() => null);
  }

  const sent = await channel
    .send({
      embeds: [buildMemberDiaryRulesEmbed()],
      components: [buildMemberDiaryRoleButtonRow()]
    })
    .catch(() => null);

  if (wasLocked && typeof channel.setLocked === "function") {
    await channel.setLocked(true).catch(() => null);
  }

  if (!sent) return;

  await markStartupNoticeSent(MEMBER_DIARY_RULES_NOTICE_KEY, {
    channelId: MEMBER_DIARY_RULES_CHANNEL_ID,
    messageId: sent.id
  }).catch(() => null);
}

function buildAfkMentionEmbed(afkEntries) {
  const lines = afkEntries
    .map(
      (entry) =>
        `<:dns_clingfy_emoji:1476592669697507338> ${entry.user} is afk since <t:${entry.sinceUnix}:R>\n` +
        `-# reason: ${entry.reason}`
    )
    .join("\n\n");

  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(
      `### <:dns_clingfy_emoji:1476592669697507338> afk __notice__ ♡\n\n` +
        `${lines}\n\n` +
        `<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildAfkErrorEmbed(message) {
  return new EmbedBuilder().setColor(0xffedfa).setDescription(
    `### <:poutsy:1476477591782428753> afk failed\n` +
      `-# ${message}`
  );
}

function buildGuessNumberHintEmbed({ user, guess, hint, upTo }) {
  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(
      `### <:dns_clingfy_emoji:1476592669697507338> __guess number__ ♡\n\n` +
        `<:dns_clingfy_emoji:1476592669697507338> player: ${user}\n` +
        `<:dns_clingfy_emoji:1476592669697507338> guess: **${guess}**\n` +
        `<:dns_clingfy_emoji:1476592669697507338> hint: **${hint}**\n` +
        `<:dns_clingfy_emoji:1476592669697507338> range: **1-${upTo}**\n\n` +
        `<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildGuessNumberWinEmbed({ winnerUser, hostId, answer, attempts }) {
  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(
      `### <:dns_clingfy_emoji:1476592669697507338> __guess number__ ♡\n\n` +
        `<:dns_clingfy_emoji:1476592669697507338> winner: ${winnerUser}\n` +
        `<:dns_clingfy_emoji:1476592669697507338> host: <@${hostId}>\n` +
        `<:dns_clingfy_emoji:1476592669697507338> number: **${answer}**\n` +
        `<:dns_clingfy_emoji:1476592669697507338> attempts: **${attempts}**\n\n` +
        `<:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338><:dns_clingfy_emoji:1476592669697507338> <:dns_nwerdi:1486957880694407338><:dns_clingfy_border:1486960407414308925>`
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

const TICKET_TOS_ACCEPT_BUTTON_ID = "ticket:accept_tos";
const TICKET_FASTPASS_REQUEST_REGEX = /\bfastpass\s*pls\b/i;

const UGC_INTENT_REGEX = /\b(ugc|commission|upload|fp)\b/i;

/** TOS bot often sends embeds; content alone is empty. Collect all visible text. */
function getMessageSearchableText(message) {
  const parts = [message.content || ""];
  for (const embed of message.embeds.values()) {
    if (embed.title) parts.push(embed.title);
    if (embed.description) parts.push(embed.description);
    for (const field of embed.fields ?? []) {
      parts.push(field.name || "", field.value || "");
    }
    if (embed.footer?.text) parts.push(embed.footer.text);
    if (embed.author?.name) parts.push(embed.author.name);
  }
  return parts.join("\n");
}

function looksLikeTosAccepted(channel, rawText, ownerIdHint = null) {
  const text = rawText.replace(/\s+/g, " ").trim();
  if (!new RegExp(TICKET_TOS_ACCEPTED_MARKER, "i").test(text)) return false;

  const ownerMatch = channel.topic?.match(/owner:(\d{17,20})/);
  const ownerId = String(ownerIdHint || ownerMatch?.[1] || "").trim() || null;
  if (!ownerId) return true;

  return text.includes(`<@${ownerId}>`) || text.includes(`<@!${ownerId}>`);
}

function getTicketOwnerIdFromChannel(channel) {
  const ownerMatch = channel?.topic?.match(/owner:(\d{17,20})/);
  return ownerMatch?.[1] || null;
}

function isThreadTicketChannel(client, channel) {
  if (!channel?.isThread?.()) return false;

  const ticketMeta = client.ticketMetaByChannel?.get(channel.id);
  if (ticketMeta?.ticketKind === "thread") return true;

  const config = threadTicketConfigModule.getThreadTicketConfig(client, channel.guildId);
  if (!config?.threadParentChannelId) return false;

  const matchesParent = channel.parentId === config.threadParentChannelId;
  if (!matchesParent) return false;

  return isRecognizedTicketChannelName(channel?.name);
}

function getTicketOwnerIdFromRuntimeState(client, channel, ticketFlow) {
  if (ticketFlow?.ownerId) return ticketFlow.ownerId;

  const ticketMeta = client.ticketMetaByChannel?.get(channel?.id);
  if (ticketMeta?.openedByUserId) return ticketMeta.openedByUserId;

  if (channel?.isThread?.() && channel.ownerId && channel.ownerId !== client.user?.id) {
    return channel.ownerId;
  }

  const threadOwnerMatch = String(channel?.name || "").match(/-(\d{17,20})$/);
  if (threadOwnerMatch?.[1]) {
    return threadOwnerMatch[1];
  }

  return getTicketOwnerIdFromChannel(channel);
}

function getTicketComplianceRoleId(client, channel) {
  const ticketMeta = client.ticketMetaByChannel?.get(channel?.id);
  return String(ticketMeta?.complianceRoleId || TICKET_COMPLIANCE_ROLE_ID || "").trim() || null;
}

async function grantBuyerRoleForMember(guild, userId, reason = "Granted via ticket TOS acceptance") {
  if (!guild || !userId) {
    return { ok: false, reason: "missing_context" };
  }

  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) {
    return { ok: false, reason: "missing_member" };
  }

  const role =
    guild.roles.cache.get(BUYER_ROLE_ID) ||
    (await guild.roles.fetch(BUYER_ROLE_ID).catch(() => null));
  if (!role) {
    return { ok: false, reason: "missing_role" };
  }

  if (member.roles.cache.has(BUYER_ROLE_ID)) {
    return { ok: true, changed: false, role };
  }

  try {
    await member.roles.add(BUYER_ROLE_ID, reason);
    return { ok: true, changed: true, role };
  } catch (error) {
    console.warn("[BuyerRole] Failed to grant buyer role:", error?.message || error);
    return { ok: false, reason: "assign_failed", role };
  }
}

function getTicketFlowState(client, channel) {
  if (!client.ticketFlowByChannel) {
    client.ticketFlowByChannel = new Map();
  }

  const existing = client.ticketFlowByChannel.get(channel.id);
  if (existing) return existing;

  const isAcceptedInRuntime = client.ticketTosAcceptedChannels instanceof Set && client.ticketTosAcceptedChannels.has(channel.id);
  const resolvedTicketType = resolveCategoryTicketTypeForChannel(client, channel);
  const initialStage = isAcceptedInRuntime
    ? ticketOrderWorkflowModule.supportsManagedTicketType(resolvedTicketType)
      ? "order_collecting"
      : "completed"
    : "waiting_tos";

  const initialState = {
    stage: initialStage,
    ownerId: getTicketOwnerIdFromChannel(channel),
    selectedForm: resolvedTicketType || null
  };
  client.ticketFlowByChannel.set(channel.id, initialState);
  return initialState;
}

function detectTicketIntent(text) {
  return UGC_INTENT_REGEX.test(String(text || "")) ? "ugc" : null;
}

function looksLikeSubmittedTicketForm(text) {
  const raw = String(text || "");
  return UGC_FORM_MARKERS.some((pattern) => pattern.test(raw));
}

function detectSubmittedFormType(text) {
  const raw = String(text || "");
  return UGC_FORM_MARKERS.some((pattern) => pattern.test(raw)) ? "ugc" : null;
}

async function findTicketFormSubmissionInChannel(channel, ownerId = null) {
  if (!channel?.messages?.fetch) return null;

  let before;
  let scanned = 0;
  const maxToScan = 200;

  while (scanned < maxToScan) {
    const batch = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!batch?.size) break;

    const chronological = Array.from(batch.values()).reverse();
    for (const message of chronological) {
      scanned += 1;
      const searchable = getMessageSearchableText(message);
      const selectedForm = detectSubmittedFormType(searchable);
      if (!selectedForm) continue;

      if (ownerId && !message.author?.bot && message.author?.id && message.author.id !== ownerId) {
        continue;
      }

      return {
        selectedForm,
        submittedAtMs: message.createdTimestamp,
        submittedByUserId: message.author?.id || ownerId || null
      };
    }

    if (batch.size < 100) break;
    before = batch.lastKey();
  }

  return null;
}

async function bootstrapTicketQueueState(client) {
  const targetGuilds = guildId
    ? [client.guilds.cache.get(guildId)].filter(Boolean)
    : Array.from(client.guilds.cache.values());

  for (const guild of targetGuilds) {
    const ticketTargets = await collectOpenTicketTargetsForGuild(client, guild);

    for (const channel of ticketTargets.values()) {
      const ticketFlow = client.ticketFlowByChannel.get(channel.id) || null;
      const ownerId = getTicketOwnerIdFromRuntimeState(client, channel, ticketFlow);
      const submission = await findTicketFormSubmissionInChannel(channel, ownerId);
      if (!submission?.selectedForm) continue;

      const currentFlow = client.ticketFlowByChannel.get(channel.id) || {
        stage: "waiting_form",
        ownerId: ownerId || submission.submittedByUserId || null,
        selectedForm: submission.selectedForm
      };
      currentFlow.stage = "completed";
      currentFlow.ownerId = ownerId || submission.submittedByUserId || currentFlow.ownerId || null;
      currentFlow.selectedForm = submission.selectedForm || currentFlow.selectedForm || null;
      client.ticketFlowByChannel.set(channel.id, currentFlow);
    }
  }
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatIso(ms) {
  if (!Number.isFinite(ms)) return "unknown";
  return new Date(ms).toISOString();
}

function sanitizeFileName(value) {
  return String(value || "ticket")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "ticket";
}

async function fetchMessagesForTranscript(channel, maxMessages = 10000) {
  const all = [];
  let before;

  while (all.length < maxMessages) {
    const batch = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!batch || batch.size === 0) break;

    const messages = [...batch.values()];
    all.push(...messages);
    before = messages[messages.length - 1]?.id;

    if (batch.size < 100 || !before) break;
  }

  all.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  return all;
}

function buildTranscriptMessageHtml(message) {
  const authorTag = escapeHtml(message.author?.tag || "Unknown User");
  const authorId = escapeHtml(message.author?.id || "unknown");
  const createdAt = escapeHtml(formatIso(message.createdTimestamp));
  const editedAt = message.editedTimestamp
    ? ` <span class="edited">(edited ${escapeHtml(formatIso(message.editedTimestamp))})</span>`
    : "";

  const avatarUrl = message.author?.displayAvatarURL?.({ extension: "png", size: 64 }) || "";
  const avatarHtml = avatarUrl
    ? `<img class="avatar" src="${escapeHtml(avatarUrl)}" alt="avatar"/>`
    : `<div class="avatar placeholder"></div>`;

  const contentHtml = message.content
    ? `<pre class="content">${escapeHtml(message.content)}</pre>`
    : "<pre class=\"content empty\">(no text content)</pre>";

  const attachmentHtml = message.attachments.size
    ? `<div class="block"><strong>Attachments</strong><ul>${[...message.attachments.values()]
        .map(
          (attachment) =>
            `<li><a href="${escapeHtml(attachment.url)}">${escapeHtml(attachment.name || attachment.url)}</a> (${escapeHtml(
              attachment.contentType || "file"
            )}, ${attachment.size} bytes)</li>`
        )
        .join("")}</ul></div>`
    : "";

  const embedHtml = message.embeds.length
    ? `<div class="block"><strong>Embeds</strong>${message.embeds
        .map((embed, index) => {
          const parts = [];
          if (embed.title) parts.push(`title: ${embed.title}`);
          if (embed.description) parts.push(`description:\n${embed.description}`);
          if (embed.url) parts.push(`url: ${embed.url}`);
          for (const field of embed.fields || []) {
            parts.push(`field ${field.name}:\n${field.value}`);
          }
          if (embed.footer?.text) parts.push(`footer: ${embed.footer.text}`);
          if (embed.author?.name) parts.push(`author: ${embed.author.name}`);

          const preview = parts.length ? parts.join("\n\n") : "(embed data with no text fields)";
          return `<details><summary>Embed ${index + 1}</summary><pre class="content">${escapeHtml(preview)}</pre></details>`;
        })
        .join("")}</div>`
    : "";

  const stickerHtml = message.stickers?.size
    ? `<div class="block"><strong>Stickers</strong><ul>${[...message.stickers.values()]
        .map((sticker) => `<li>${escapeHtml(sticker.name || sticker.id)}</li>`)
        .join("")}</ul></div>`
    : "";

  return `
    <section class="message">
      ${avatarHtml}
      <div class="body">
        <div class="meta"><strong>${authorTag}</strong> <span class="uid">(${authorId})</span> · ${createdAt}${editedAt}</div>
        ${contentHtml}
        ${attachmentHtml}
        ${embedHtml}
        ${stickerHtml}
      </div>
    </section>
  `;
}

function buildTranscriptHtml({ guild, ticketChannel, metadata, messages }) {
  const metadataRows = [
    ["Guild", `${guild?.name || "Unknown"} (${guild?.id || "unknown"})`],
    ["Ticket Channel", `#${ticketChannel?.name || "unknown"} (${ticketChannel?.id || "unknown"})`],
    ["Opened By", `${metadata.openedByTag || "unknown"} (${metadata.openedByUserId || "unknown"})`],
    ["Opened At", formatIso(metadata.openedAtMs)],
    ["Closed By", `${metadata.closedByTag || "unknown"} (${metadata.closedByUserId || "unknown"})`],
    ["Closed At", formatIso(metadata.closedAtMs)],
    ["Claimed By", metadata.claimedByUserId ? `${metadata.claimedByTag || "unknown"} (${metadata.claimedByUserId})` : "not claimed"],
    ["Claimed At", metadata.claimedAtMs ? formatIso(metadata.claimedAtMs) : "n/a"],
    ["Close Reason", metadata.closeReason || "none provided"],
    ["Message Count", String(messages.length)],
    ["Exported At", formatIso(Date.now())]
  ];

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Ticket Transcript - ${escapeHtml(ticketChannel?.name || ticketChannel?.id || "ticket")}</title>
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; font-family: Arial, sans-serif; background: #0f0f10; color: #f4f4f5; }
    .container { max-width: 1100px; margin: 0 auto; padding: 20px; }
    h1 { margin: 0 0 12px; font-size: 22px; }
    .card { background: #171717; border: 1px solid #262626; border-radius: 10px; padding: 14px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; }
    td { border-bottom: 1px solid #2a2a2a; padding: 8px; vertical-align: top; }
    td:first-child { width: 170px; color: #c7c7cb; font-weight: 700; }
    .message { display: flex; gap: 10px; background: #18181b; border: 1px solid #2a2a2a; border-radius: 10px; padding: 10px; margin-bottom: 8px; }
    .avatar { width: 38px; height: 38px; border-radius: 999px; object-fit: cover; border: 1px solid #333; }
    .avatar.placeholder { background: #2b2b30; }
    .body { flex: 1; min-width: 0; }
    .meta { color: #d4d4d8; margin-bottom: 6px; word-break: break-word; }
    .uid { color: #a1a1aa; font-size: 12px; }
    .edited { color: #a1a1aa; font-size: 12px; }
    .content { margin: 0; white-space: pre-wrap; word-break: break-word; background: #111114; border: 1px solid #2d2d35; border-radius: 8px; padding: 8px; }
    .content.empty { color: #7f7f89; }
    .block { margin-top: 8px; }
    a { color: #93c5fd; }
  </style>
</head>
<body>
  <div class="container">
    <h1>Ticket Transcript</h1>
    <section class="card">
      <table>
        ${metadataRows
          .map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`)
          .join("\n")}
      </table>
    </section>
    <section class="card">
      ${messages.map((message) => buildTranscriptMessageHtml(message)).join("\n")}
    </section>
  </div>
</body>
</html>`;
}

async function clearTicketRuntimeState(client, channelId) {
  if (!channelId) return;
  client.ticketFlowByChannel.delete(channelId);
  ticketOrderWorkflowModule.clearWorkflowState(client, channelId);
  client.tosProcessedChannels.delete(channelId);
  client.ticketTosAcceptedChannels.delete(channelId);
  client.ticketMetaByChannel.delete(channelId);
  await deleteTicketTosAcceptance(channelId).catch(() => null);
  await deleteTicketQueueEntry(channelId).catch(() => null);
}

async function createAndSendTicketTranscript(client, ticketChannel, closureInfo = {}) {
  if (!ticketChannel?.isTextBased?.()) return;

  const ticketMeta = client.ticketMetaByChannel?.get(ticketChannel.id) || {};
  const transcriptChannelId =
    String(closureInfo.transcriptChannelId || ticketMeta.transcriptChannelId || TICKET_TRANSCRIPT_CHANNEL_ID || "").trim() ||
    null;
  const transcriptChannel = transcriptChannelId
    ? await client.channels.fetch(transcriptChannelId).catch(() => null)
    : null;
  if (!transcriptChannel?.isTextBased?.()) {
    console.warn(`[TicketTranscript] Could not resolve transcript channel ${transcriptChannelId || "unknown"}`);
    return;
  }

  const ownerIdFromTopic = getTicketOwnerIdFromChannel(ticketChannel);

  const metadata = {
    openedAtMs: ticketMeta.openedAtMs || ticketChannel.createdTimestamp || Date.now(),
    openedByUserId: ticketMeta.openedByUserId || ownerIdFromTopic || "unknown",
    openedByTag: ticketMeta.openedByTag || "unknown",
    claimedByUserId: ticketMeta.claimedByUserId || null,
    claimedByTag: ticketMeta.claimedByTag || null,
    claimedAtMs: ticketMeta.claimedAtMs || null,
    closedAtMs: closureInfo.closedAtMs || Date.now(),
    closedByUserId: closureInfo.closedByUserId || "unknown",
    closedByTag: closureInfo.closedByTag || "unknown",
    closeReason: closureInfo.closeReason ? String(closureInfo.closeReason).slice(0, 2000) : null
  };

  const messages = await fetchMessagesForTranscript(ticketChannel).catch(() => []);
  const html = buildTranscriptHtml({
    guild: ticketChannel.guild,
    ticketChannel,
    metadata,
    messages
  });

  const baseName = sanitizeFileName(ticketChannel.name || `ticket-${ticketChannel.id}`);
  const attachment = new AttachmentBuilder(Buffer.from(html, "utf8"), {
    name: `${baseName}-${ticketChannel.id}.html`
  });

  const transcriptEmbed = new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(
      `<:__:1567791778185347162> <a:ccc:1567806881785839746> <:hmphs:1569831472909525162><:bb:1569218056373272709><:hmphs:1569831509731442720> <a:ccc:1567806881785839746>
## ．꒰__ticket transcript ♡__
<:__:1567791778185347162>
<:hmphs:1569830123329429596> _ _ **ticket information.**
<:hmphs:1570317847765319690> channel: <#${ticketChannel.id}>
<:hmphs:1570317847765319690> opened by: <@${metadata.openedByUserId}> (\`${metadata.openedByUserId}\`)
<:hmphs:1570317847765319690> closed by: <@${metadata.closedByUserId}> (\`${metadata.closedByUserId}\`)

<:hmphs:1569830123329429596> _ _ **ticket activity.**
<:hmphs:1570317847765319690> opened: <t:${Math.floor(metadata.openedAtMs / 1000)}:F>
<:hmphs:1570317847765319690> closed: <t:${Math.floor(metadata.closedAtMs / 1000)}:F>
<:hmphs:1570317847765319690> messages: **${messages.length}**
<:hmphs:1570317847765319690> reason: ${metadata.closeReason || "none provided"}`
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });

  await transcriptChannel.send({
    embeds: [transcriptEmbed],
    files: [attachment]
  });
}

function buildTicketCreatedDmText(ticketChannel, createdAt) {
  const createdUnix = Math.floor(createdAt.getTime() / 1000);
  return `##   ticket created ! <:hmphs:1569831472909525162><:hmphs:1569831509731442720> 
 <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>
<:__:1567791778185347162> 
<:bb:1567791880140365956> **ticket status**
<:cc:1567791930832588820> your ticket is now open! 
<:__:1567791778185347162>
<:bb:1567791880140365956> **ticket**
<:cc:1567791930832588820> ${ticketChannel}
<:__:1567791778185347162>
<:bb:1567791880140365956> **created**
<:cc:1567791930832588820> <t:${createdUnix}:F>
<:__:1567791778185347162>
<:bb:1567791880140365956> **please remember**
<:cc:1567791930832588820>  keep an eye on your ticket and respond when a staff member reaches out.
<:__:1567791778185347162>
 <:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486><:hmphs:1569830450459836486> <:__:1567791778185347162>`.trim();
}

function buildTicketControlRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("ticket:close").setLabel("CLOSE").setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId("ticket:close_reason")
      .setLabel("CLOSE WITH REASON")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("ticket:claim").setLabel("CLAIM").setStyle(ButtonStyle.Success)
  );
}

function getTicketWelcomeText(ticketType) {
  if (ticketType === TICKET_TYPE_SUPPORT) {
    return SUPPORT_TICKET_WELCOME_TEXT;
  }

  return NEW_ORDER_TEXT;
}

function getCategoryTicketVisibleRoleIds() {
  return TICKET_ROLE_IDS;
}

function resolveConfiguredComponentEmoji(rawEmoji) {
  const emojiValue = String(rawEmoji || "").trim();
  if (!emojiValue) return null;

  const customEmojiMatch = emojiValue.match(/^<(a?):([A-Za-z0-9_~]+):(\d+)>$/);
  if (customEmojiMatch) {
    const [, animatedFlag, name, id] = customEmojiMatch;
    return {
      id,
      name,
      animated: animatedFlag === "a"
    };
  }

  return emojiValue;
}

function buildTicketTypeSelectRow() {
  const ticketPanelMenu = PLAIN_TEXT_COPY.core.ticketPanelMenu || {};
  const ticketPanelOptions = ticketPanelMenu.options || {};
  const select = new StringSelectMenuBuilder()
    .setCustomId(TICKET_PANEL_SELECT_ID)
    .setPlaceholder(ticketPanelMenu.placeholder || "select ticket type");

  const optionConfigs = [
    { value: TICKET_TYPE_UGC, config: ticketPanelOptions.ugc_services, fallbackLabel: "ugc services" },
    { value: TICKET_TYPE_DISCORD_SERVICES, config: ticketPanelOptions.discord_services, fallbackLabel: "purchases" },
    { value: TICKET_TYPE_SUPPORT, config: ticketPanelOptions.goodies_support, fallbackLabel: "goodies & support" }
  ];

  const options = optionConfigs.map(({ value, config, fallbackLabel }) => {
    const option = new StringSelectMenuOptionBuilder()
      .setLabel(String(config?.label || fallbackLabel).trim() || fallbackLabel)
      .setValue(value);

    const description = String(config?.description || "").trim();
    if (description) {
      option.setDescription(description.slice(0, 100));
    }

    const emoji = resolveConfiguredComponentEmoji(config?.emoji);
    if (emoji) {
      option.setEmoji(emoji);
    }

    return option;
  });

  select.addOptions(...options);

  return new ActionRowBuilder().addComponents(select);
}

function buildDiscordServiceEmbed(description) {
  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(String(description || "").trim());
}

function buildCopyableOrderLayoutContent(layoutText) {
  return String(layoutText || "").trim();
}

function isConfiguredOrderLayout(layoutText) {
  const normalized = String(layoutText || "").trim();
  if (!normalized) return false;
  if (/^blank$/i.test(normalized)) return false;
  return !/\border layout placeholder\b/i.test(normalized);
}

function beginOrderLayoutSelectCooldown(interaction) {
  const userId = String(interaction?.user?.id || "").trim();
  const channelId = String(interaction?.channelId || "").trim();
  const guildId = String(interaction?.guildId || "direct").trim();
  if (!userId || !channelId) return { allowed: true, key: null, retryAfterSeconds: 0 };

  const key = `${guildId}:${channelId}:${userId}`;
  const now = Date.now();
  const expiresAt = Number(orderLayoutSelectCooldowns.get(key) || 0);
  if (expiresAt > now) {
    return {
      allowed: false,
      key,
      retryAfterSeconds: Math.max(1, Math.ceil((expiresAt - now) / 1000))
    };
  }

  orderLayoutSelectCooldowns.set(key, now + ORDER_LAYOUT_SELECT_COOLDOWN_MS);
  return { allowed: true, key, retryAfterSeconds: 0 };
}

function clearOrderLayoutSelectCooldown(cooldown) {
  if (cooldown?.key) orderLayoutSelectCooldowns.delete(cooldown.key);
}

async function replyWithOrderLayoutCooldown(interaction, cooldown) {
  await interaction.reply({
    content: `Please wait ${cooldown.retryAfterSeconds} second${cooldown.retryAfterSeconds === 1 ? "" : "s"} before selecting another order layout.`,
    flags: MessageFlags.Ephemeral
  });
}

async function sendCopyableOrderLayout(channel, layoutText) {
  if (!channel?.send || !String(layoutText || "").trim()) {
    return { promptMessage: null, layoutMessage: null };
  }

  const combinedMessage = await channel
    .send({
      content: buildCopyableOrderLayoutContent(layoutText),
      embeds: [buildDiscordServiceEmbed(ORDER_FORM_COPY_PROMPT_TEXT)],
      allowedMentions: { parse: [], users: [], roles: [], repliedUser: false }
    })
    .catch(() => null);

  return { promptMessage: combinedMessage, layoutMessage: combinedMessage };
}

function buildComsServicesMenuRow(requesterUserId) {
  const select = new StringSelectMenuBuilder()
    .setCustomId(`${COMS_SERVICES_MENU_SELECT_PREFIX}${requesterUserId}`)
    .setPlaceholder("◞ ° order form selection . .");

  const options = COMS_SERVICE_OPTIONS.map((config) => {
    const option = new StringSelectMenuOptionBuilder()
      .setLabel(String(config.label || config.value).slice(0, 100))
      .setValue(String(config.value).slice(0, 100));
    const description = String(config.description || "").trim();
    if (description) option.setDescription(description.slice(0, 100));
    const emoji = resolveConfiguredComponentEmoji(config.emoji);
    if (emoji) option.setEmoji(emoji);
    return option;
  });

  select.addOptions(...options);
  return new ActionRowBuilder().addComponents(select);
}

function buildSupportServicesMenuRow(requesterUserId) {
  const select = new StringSelectMenuBuilder()
    .setCustomId(`${SUPPORT_SERVICES_MENU_SELECT_PREFIX}${requesterUserId}`)
    .setPlaceholder("◞ ° support form selection . .");

  const options = SUPPORT_SERVICE_OPTIONS.map((config) => {
    const option = new StringSelectMenuOptionBuilder()
      .setLabel(String(config.label || config.value).slice(0, 100))
      .setValue(String(config.value).slice(0, 100));
    const description = String(config.description || "").trim();
    if (description) option.setDescription(description.slice(0, 100));
    const emoji = resolveConfiguredComponentEmoji(config.emoji);
    if (emoji) option.setEmoji(emoji);
    return option;
  });

  select.addOptions(...options);
  return new ActionRowBuilder().addComponents(select);
}

function buildDiscordServicesMenuRow(requesterUserId) {
  const select = new StringSelectMenuBuilder()
    .setCustomId(`${DISCORD_SERVICES_MENU_SELECT_PREFIX}${requesterUserId}`)
    .setPlaceholder("◞ ° purchase form selection . .");

  const options = DISCORD_SERVICE_OPTIONS.map((config) => {
    const option = new StringSelectMenuOptionBuilder()
      .setLabel(String(config.label || config.value).slice(0, 100))
      .setValue(String(config.value).slice(0, 100));
    const description = String(config.description || "").trim();
    if (description) option.setDescription(description.slice(0, 100));
    const emoji = resolveConfiguredComponentEmoji(config.emoji);
    if (emoji) option.setEmoji(emoji);
    return option;
  });

  select.addOptions(...options);

  return new ActionRowBuilder().addComponents(select);
}

function buildTicketRequestModal(ticketType) {
  const modal = new ModalBuilder()
    .setCustomId(`${TICKET_MODAL_PREFIX}${ticketType}`)
    .setTitle(`${ticketType} ticket form`);

  if (ticketType === TICKET_TYPE_UGC) {
    const typeInput = new TextInputBuilder()
      .setCustomId("ugc_type")
      .setLabel("Text / name + scale (1.0–3.0):")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(120);
    const styleInput = new TextInputBuilder()
      .setCustomId("ugc_style")
      .setLabel("Style / theme:")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(200);
    const referencesInput = new TextInputBuilder()
      .setCustomId("ugc_references")
      .setLabel("Example / references:")
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(500);
    const colorsDetailsInput = new TextInputBuilder()
      .setCustomId("ugc_colors_details")
      .setLabel("Colors + charms:")
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(500);
    const deliveryInput = new TextInputBuilder()
      .setCustomId("ugc_delivery")
      .setLabel("Payment method + fastpass/upload:")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(120);

    modal.addComponents(
      new ActionRowBuilder().addComponents(typeInput),
      new ActionRowBuilder().addComponents(styleInput),
      new ActionRowBuilder().addComponents(referencesInput),
      new ActionRowBuilder().addComponents(colorsDetailsInput),
      new ActionRowBuilder().addComponents(deliveryInput)
    );
    return modal;
  }

  if (ticketType === TICKET_TYPE_SUPPORT) {
    const needInput = new TextInputBuilder()
      .setCustomId("support_need")
      .setLabel("what do you need help with?")
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(300);
    const categoryInput = new TextInputBuilder()
      .setCustomId("support_category")
      .setLabel("category (issue/bug/question/report/other)")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(80);
    const descriptionInput = new TextInputBuilder()
      .setCustomId("support_description")
      .setLabel("describe your issue")
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(500);
    const happenedInput = new TextInputBuilder()
      .setCustomId("support_when")
      .setLabel("when did it happen?")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(120);
    const proofInput = new TextInputBuilder()
      .setCustomId("support_proof")
      .setLabel("any proof or screenshots?")
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(500);

    modal.addComponents(
      new ActionRowBuilder().addComponents(needInput),
      new ActionRowBuilder().addComponents(categoryInput),
      new ActionRowBuilder().addComponents(descriptionInput),
      new ActionRowBuilder().addComponents(happenedInput),
      new ActionRowBuilder().addComponents(proofInput)
    );
    return modal;
  }

  return null;
}

function getOrderSummaryFallbackText() {
  return PLAIN_TEXT_COPY.commands.order?.states?.notAvailable || "N/A";
}

function parseUgcTypeInput(rawValue) {
  const fallbackText = getOrderSummaryFallbackText();
  const value = String(rawValue || "").trim();
  if (!value) {
    return {
      textName: fallbackText,
      scale: fallbackText
    };
  }

  const explicitScaleMatch = value.match(/^(.*?)(?:\s*(?:\||,|;|-)\s*)?scale\s*[:=]?\s*([0-9]+(?:\.[0-9]+)?)$/i);
  if (explicitScaleMatch?.[1] && explicitScaleMatch?.[2]) {
    return {
      textName: explicitScaleMatch[1].trim() || fallbackText,
      scale: explicitScaleMatch[2].trim() || fallbackText
    };
  }

  const trailingScaleMatch = value.match(/^(.*?)(?:\s*(?:\||,|;|\/|-)\s*|\s+)([0-9]+(?:\.[0-9]+)?)$/);
  if (trailingScaleMatch?.[1] && trailingScaleMatch?.[2]) {
    const parsedScale = Number.parseFloat(trailingScaleMatch[2]);
    if (Number.isFinite(parsedScale) && parsedScale >= 0.5 && parsedScale <= 5) {
      return {
        textName: trailingScaleMatch[1].trim() || fallbackText,
        scale: trailingScaleMatch[2].trim() || fallbackText
      };
    }
  }

  return {
    textName: value,
    scale: fallbackText
  };
}

function parseUgcDeliveryInput(rawValue) {
  const fallbackText = getOrderSummaryFallbackText();
  const value = String(rawValue || "").trim();
  if (!value) {
    return {
      paymentMethod: fallbackText,
      fastpassOrUpload: fallbackText
    };
  }

  const explicitFastpassMatch = value.match(/^(.*?)(?:\s*(?:\||,|;|-)\s*)?(fastpass|upload|fp)\s*[:=]?\s*(.+)$/i);
  if (explicitFastpassMatch?.[1] && explicitFastpassMatch?.[3]) {
    return {
      paymentMethod: explicitFastpassMatch[1].trim() || fallbackText,
      fastpassOrUpload: `${explicitFastpassMatch[2].trim()}: ${explicitFastpassMatch[3].trim()}` || fallbackText
    };
  }

  for (const separator of [" | ", " / ", " - ", ", ", "|", "/", "-", ";"]) {
    if (!value.includes(separator)) continue;
    const parts = value.split(separator).map((entry) => entry.trim()).filter(Boolean);
    if (parts.length < 2) continue;

    return {
      paymentMethod: parts[0] || fallbackText,
      fastpassOrUpload: parts.slice(1).join(separator.trim() ? ` ${separator.trim()} ` : " ").trim() || fallbackText
    };
  }

  return {
    paymentMethod: value,
    fastpassOrUpload: fallbackText
  };
}

function buildUgcTicketOrderSummaryEmbed(interaction) {
  const ugcType = interaction.fields.getTextInputValue("ugc_type").trim();
  const ugcStyle = interaction.fields.getTextInputValue("ugc_style").trim();
  const ugcReferences = interaction.fields.getTextInputValue("ugc_references").trim();
  const ugcColorsDetails = interaction.fields.getTextInputValue("ugc_colors_details").trim();
  const ugcDelivery = interaction.fields.getTextInputValue("ugc_delivery").trim();
  const parsedType = parseUgcTypeInput(ugcType);
  const parsedDelivery = parseUgcDeliveryInput(ugcDelivery);

  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(
      EMBED_COPY.core.ugcTicketOrderSummary({
        textName: parsedType.textName,
        scale: parsedType.scale,
        styleTheme: ugcStyle || getOrderSummaryFallbackText(),
        references: ugcReferences || getOrderSummaryFallbackText(),
        colorsAndCharms: ugcColorsDetails || getOrderSummaryFallbackText(),
        paymentMethod: parsedDelivery.paymentMethod,
        fastpassOrUpload: parsedDelivery.fastpassOrUpload
      })
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildSupportTicketOrderSummaryEmbed(interaction) {
  const supportNeed = interaction.fields.getTextInputValue("support_need").trim();
  const supportCategory = interaction.fields.getTextInputValue("support_category").trim();
  const supportDescription = interaction.fields.getTextInputValue("support_description").trim();
  const supportWhen = interaction.fields.getTextInputValue("support_when").trim();
  const supportProof = interaction.fields.getTextInputValue("support_proof").trim();
  const discordUsername = `${interaction.user.username} (${interaction.user.id})`;

  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(
      EMBED_COPY.core.supportTicketOrderSummary({
        discordUsername,
        supportNeed: supportNeed || getOrderSummaryFallbackText(),
        supportCategory: supportCategory || getOrderSummaryFallbackText(),
        supportDescription: supportDescription || getOrderSummaryFallbackText(),
        supportWhen: supportWhen || getOrderSummaryFallbackText(),
        supportProof: supportProof || getOrderSummaryFallbackText()
      })
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildTicketFormPayloadFromModal(ticketType, interaction) {
  if (ticketType === TICKET_TYPE_UGC) {
    const ugcType = interaction.fields.getTextInputValue("ugc_type").trim();
    const ugcStyle = interaction.fields.getTextInputValue("ugc_style").trim();
    const ugcReferences = interaction.fields.getTextInputValue("ugc_references").trim();
    const ugcColorsDetails = interaction.fields.getTextInputValue("ugc_colors_details").trim();
    const ugcDelivery = interaction.fields.getTextInputValue("ugc_delivery").trim();

    return {
      content: null,
      embeds: [buildUgcTicketOrderSummaryEmbed(interaction)],
      searchableText: [
        `text / name + scale: ${ugcType || getOrderSummaryFallbackText()}`,
        `style / theme: ${ugcStyle || getOrderSummaryFallbackText()}`,
        `references: ${ugcReferences || getOrderSummaryFallbackText()}`,
        `colors + charms: ${ugcColorsDetails || getOrderSummaryFallbackText()}`,
        `payment method + fastpass/upload: ${ugcDelivery || getOrderSummaryFallbackText()}`
      ].join("\n")
    };
  }

  if (ticketType === TICKET_TYPE_SUPPORT) {
    const supportNeed = interaction.fields.getTextInputValue("support_need").trim();
    const supportCategory = interaction.fields.getTextInputValue("support_category").trim();
    const supportDescription = interaction.fields.getTextInputValue("support_description").trim();
    const supportWhen = interaction.fields.getTextInputValue("support_when").trim();
    const supportProof = interaction.fields.getTextInputValue("support_proof").trim();

    return {
      content: null,
      embeds: [buildSupportTicketOrderSummaryEmbed(interaction)],
      searchableText: [
        `what do you need help with: ${supportNeed || getOrderSummaryFallbackText()}`,
        `category: ${supportCategory || getOrderSummaryFallbackText()}`,
        `describe your issue: ${supportDescription || getOrderSummaryFallbackText()}`,
        `when did it happen: ${supportWhen || getOrderSummaryFallbackText()}`,
        `proof: ${supportProof || getOrderSummaryFallbackText()}`
      ].join("\n")
    };
  }

  return null;
}

function getTicketParentCategoryIdByType(ticketType) {
  if (ticketType === TICKET_TYPE_UGC) return COMMS_TICKET_CATEGORY_ID;
  if (String(ticketType || "").trim().toLowerCase() === TICKET_TYPE_DISCORD_SERVICES) {
    return COMMS_TICKET_CATEGORY_ID;
  }
  if (ticketType === TICKET_TYPE_SUPPORT) return HELP_TICKET_CATEGORY_ID;
  return COMMS_TICKET_CATEGORY_ID;
}

async function findExistingOpenCategoryTicket(guild, ownerUserId) {
  if (!guild?.channels?.cache || !ownerUserId) return null;

  return (
    guild.channels.cache.find(
      (ch) =>
        ch.type === ChannelType.GuildText &&
        CATEGORY_TICKET_PARENT_IDS.has(String(ch.parentId || "")) &&
        ch.topic?.includes(`owner:${ownerUserId}`) &&
        !ch.name.startsWith("closed-")
    ) || null
  );
}

async function getTicketOpeningRestriction(interaction, client, ticketType = null) {
  const freshMember = interaction.guild?.members?.fetch && interaction.user?.id
    ? await interaction.guild.members
        .fetch({ user: interaction.user.id, force: true })
        .catch(() => null)
    : null;
  const roleAccess = await ticketAccessModule.evaluateTicketOpeningRoles(
    client,
    interaction.guildId,
    freshMember || interaction.member
  );
  if (roleAccess.blacklisted) {
    return ticketAccessModule.BLACKLISTED_TICKET_MESSAGE;
  }

  const ticketStatusState = await getTicketStatusPanelState(interaction.guildId).catch(() => null);
  const ticketsAreOpen = ticketType
    ? ticketStatusPanelModule.isTicketTypeOpenInState(ticketStatusState, ticketType)
    : ticketStatusState?.ticketsOpen !== false;
  if (ticketsAreOpen || roleAccess.whitelisted) return null;

  const statusChannelMention = ticketStatusState?.channelId ? `<#${ticketStatusState.channelId}>` : null;
  if (!ticketType || ticketStatusState?.ticketsOpen === false) {
    return PLAIN_TEXT_COPY.commands.ticketStatus.ticketsClosed(statusChannelMention);
  }

  return PLAIN_TEXT_COPY.commands.ticketStatus.ticketTypeClosed(
    ticketStatusPanelModule.getTicketTypeStatusLabel(ticketType),
    statusChannelMention
  );
}

async function createCategoryTicketFromSubmission(
  interaction,
  client,
  ticketType,
  formPayload,
  parentCategoryIdOverride = null
) {
  const openingRestriction = await getTicketOpeningRestriction(interaction, client, ticketType);
  if (openingRestriction) {
    return {
      ok: false,
      message: openingRestriction
    };
  }

  const parentCategoryId = String(parentCategoryIdOverride || getTicketParentCategoryIdByType(ticketType)).trim();
  const parentCategory =
    interaction.guild.channels.cache.get(parentCategoryId) ||
    (await interaction.guild.channels.fetch(parentCategoryId).catch(() => null));
  if (!parentCategory || parentCategory.type !== ChannelType.GuildCategory) {
    return {
      ok: false,
      message: "The ticket category for this selection is missing or invalid."
    };
  }

  const existingTicket = await findExistingOpenCategoryTicket(interaction.guild, interaction.user.id);
  if (existingTicket) {
    return {
      ok: false,
      message: `You already have an open ticket: ${existingTicket}`
    };
  }

  const existingTicketTargets = await collectOpenTicketTargetsForGuild(client, interaction.guild);
  const highestExistingTicketNumber = getHighestExistingTicketNumberForType(
    client,
    existingTicketTargets.values(),
    ticketType
  );
  if (highestExistingTicketNumber > 0) {
    await setTicketCounterAtLeast(
      interaction.guildId,
      highestExistingTicketNumber,
      getTicketCounterScope(ticketType)
    ).catch(() => null);
  }

  const counterResult = await getAndIncrementTicketCounter(interaction.guildId, getTicketCounterScope(ticketType));
  const ticketNumber = counterResult.ok ? counterResult.count : 1;
  const channelName = buildCategoryTicketChannelName({
    rawUsername: interaction.user?.username,
    ticketType,
    ticketNumber
  });

  const permissionOverwrites = [
    buildTicketHiddenOverwrite(interaction.guild.roles.everyone.id),
    buildTicketAccessOverwrite(interaction.user.id)
  ];

  const helperMember = await interaction.guild.members.fetch(TICKET_HELPER_USER_ID).catch(() => null);
  if (helperMember) {
    permissionOverwrites.push(buildTicketAccessOverwrite(helperMember.id));
  }

  for (const roleId of getCategoryTicketVisibleRoleIds(ticketType)) {
    const role =
      interaction.guild.roles.cache.get(roleId) ||
      (await interaction.guild.roles.fetch(roleId).catch(() => null));
    if (!role) continue;
    permissionOverwrites.push(buildTicketAccessOverwrite(role.id));
  }

  const ticketChannel = await interaction.guild.channels
    .create({
      name: channelName,
      type: ChannelType.GuildText,
      parent: parentCategory.id,
      topic: `owner:${interaction.user.id}`,
      permissionOverwrites
    })
    .catch(() => null);

  if (!ticketChannel) {
    return {
      ok: false,
      message: "I couldn't create your ticket. Check my channel permissions."
    };
  }

  const guildIcon = interaction.guild.iconURL({ extension: "png", size: 256 });
  const controlRow = buildTicketControlRow();
  const controlMessageParts = [
    `<@${interaction.user.id}>`,
    ...TICKET_OPENING_STAFF_ROLE_IDS.map((roleId) => `<@&${roleId}>`)
  ];

  const sentControlMessage = await ticketChannel.send({
    content: controlMessageParts.join(" "),
    embeds: [buildTicketTosEmbed(guildIcon)],
    components: [controlRow],
    allowedMentions: {
      parse: [],
      roles: TICKET_OPENING_STAFF_ROLE_IDS,
      users: [interaction.user.id]
    }
  });
  client.registerInteractiveMessage(sentControlMessage);

  const sentTosPrompt = await sendTicketTosPrompt(ticketChannel, guildIcon, "category ticket", {
    ownerId: interaction.user.id,
    pingOwner: true,
    pingStaff: true
  });
  if (sentTosPrompt && typeof client.registerInteractiveMessage === "function") {
    client.registerInteractiveMessage(sentTosPrompt);
  }

  client.ticketFlowByChannel.set(ticketChannel.id, {
    stage: "waiting_tos",
    ownerId: interaction.user.id,
    selectedForm: ticketType
  });
  client.ticketTosAcceptedChannels.delete(ticketChannel.id);
  client.tosProcessedChannels.delete(ticketChannel.id);
  client.ticketMetaByChannel.set(ticketChannel.id, {
    openedByUserId: interaction.user.id,
    openedByTag: interaction.user.tag,
    openedAtMs: Date.now(),
    guildId: interaction.guild.id,
    channelId: ticketChannel.id,
    transcriptChannelId: TICKET_TRANSCRIPT_CHANNEL_ID,
    complianceRoleId: TICKET_COMPLIANCE_ROLE_ID,
    ticketKind: "channel",
    ticketType,
    initialOrderFormText: String(formPayload?.searchableText || "").trim() || null
  });

  const dmEmbed = new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(buildTicketCreatedDmText(ticketChannel, new Date()))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
  if (guildIcon) dmEmbed.setThumbnail(guildIcon);
  await interaction.user.send({ embeds: [dmEmbed] }).catch(() => null);

  return { ok: true, channel: ticketChannel };
}

function buildTicketTosEmbed(guildIcon = null) {
  const embed = new EmbedBuilder().setColor(0xffedfa).setDescription(TICKET_TOS_TEXT).setFooter({
    text: EMBED_COPY.shared.footers.default
  });
  if (guildIcon) embed.setThumbnail(guildIcon);
  return embed;
}

function buildTicketReminderEmbed(guildIcon = null) {
  const embed = new EmbedBuilder().setColor(0xffedfa).setDescription(TICKET_ACCEPT_REMINDER_TEXT).setFooter({
    text: EMBED_COPY.shared.footers.default
  });
  if (guildIcon) embed.setThumbnail(guildIcon);
  return embed;
}

function buildTicketTosRow({ includeEmoji = true } = {}) {
  const ticketTosButton = PLAIN_TEXT_COPY.core.ticketTosButton || {};
  const button = new ButtonBuilder()
    .setCustomId(TICKET_TOS_ACCEPT_BUTTON_ID)
    .setLabel(String(ticketTosButton.label || "accept").trim() || "accept")
    .setStyle(ButtonStyle.Secondary);

  if (includeEmoji) {
    const emoji = resolveConfiguredComponentEmoji(ticketTosButton.emoji);
    if (emoji) {
      button.setEmoji(emoji);
    }
  }

  return new ActionRowBuilder().addComponents(button);
}

async function sendTicketTosPrompt(channel, guildIcon = null, contextLabel = "ticket", options = {}) {
  if (!channel?.send) return null;

  const payload = {
    content: TICKET_ACCEPT_REMINDER_TEXT,
    components: [buildTicketTosRow({ includeEmoji: true })],
    allowedMentions: { parse: [], users: [], roles: [], repliedUser: false }
  };

  try {
    return await channel.send(payload);
  } catch (error) {
    console.warn(`[TicketTOS] Failed to send ${contextLabel} TOS prompt with configured emoji:`, error?.rawError || error?.message || error);
  }

  try {
    return await channel.send({
      content: TICKET_ACCEPT_REMINDER_TEXT,
      components: [buildTicketTosRow({ includeEmoji: false })],
      allowedMentions: { parse: [], users: [], roles: [], repliedUser: false }
    });
  } catch (error) {
    console.warn(`[TicketTOS] Failed to send ${contextLabel} TOS prompt without emoji:`, error?.rawError || error?.message || error);
    return null;
  }
}

function buildTicketTosAcceptedText(userId) {
  return [
    `<:__:1567791778185347162><:__:1567791778185347162> <:hmphs:1569831472909525162> <:bb:1567791873139937322> <:hmphs:1569831509731442720> 
## ．꒰ <a:ccc:1567806881785839746>  __  TOS accepted ! __
-# <:__:1567791778185347162>꒰   successfully accepted the TOS ♡
-# <:__:1567791778185347162> <:hmphs:1570317847765319690>  <@${userId}>  can now type in this ticket <:hmphs:1570317847765319690>
_ _ <:__:1567791778185347162> ﹒    ﹒    ﹒    ﹒    ﹒    ﹒  ﹒
    `
  ].join("\n");
}

function buildTicketAcceptedStartPrompt(ticketType, userId) {
  const normalizedType = String(ticketType || "").trim().toLowerCase();
  const template = String(TICKET_ACCEPTED_START_PROMPTS?.[normalizedType] || "").trim();
  if (!template || !userId) return null;
  return template.replace(/\{user\.mention\}/g, `<@${userId}>`);
}

async function sendTicketAcceptedStartPrompt(channel, ticketType, userId) {
  const content = buildTicketAcceptedStartPrompt(ticketType, userId);
  if (!channel?.send || !content) return null;

  const promptMessage = await channel
    .send({
      content,
      allowedMentions: {
        parse: [],
        users: [userId],
        roles: [],
        repliedUser: false
      }
    })
    .catch(() => null);

  return promptMessage;
}

async function sendTicketCompliancePing(channel, complianceRoleId, extraText = "") {
  if (!channel?.isTextBased?.()) return;
  const pingRoleIds = TICKET_ALERT_ROLE_IDS.length
    ? TICKET_ALERT_ROLE_IDS
    : [String(complianceRoleId || "").trim()].filter(Boolean);
  const suffix = String(extraText || "").trim();

  await channel
    .send({
      content: suffix ? `${TICKET_COMPLIANCE_TEXT}\n${suffix}` : TICKET_COMPLIANCE_TEXT,
      allowedMentions: pingRoleIds.length ? { roles: pingRoleIds } : { parse: [] }
    })
    .catch(() => null);
}

async function removeThreadMemberAddMessages(threadChannel, actorId) {
  if (!threadChannel?.messages?.fetch) return;

  const recentMessages = await threadChannel.messages.fetch({ limit: 30 }).catch(() => null);
  if (!recentMessages?.size) return;

  for (const message of recentMessages.values()) {
    if (!message.deletable) continue;
    const isBotRecipientAdd = message.type === MessageType.RecipientAdd;
    const isBotAddedSystemMessage =
      message.system === true && /added\s+.+\s+to\s+the\s+thread/i.test(String(message.content || ""));
    if (!isBotRecipientAdd && !isBotAddedSystemMessage) continue;
    if (actorId && message.author?.id && message.author.id !== actorId) continue;
    await message.delete().catch(() => null);
  }
}

async function createPrivateThreadTicket(interaction, client) {
  const openingRestriction = await getTicketOpeningRestriction(interaction, client, null);
  if (openingRestriction) {
    return {
      ok: false,
      message: openingRestriction
    };
  }

  const config = threadTicketConfigModule.getThreadTicketConfig(client, interaction.guildId);
  if (!config?.threadParentChannelId) {
    return {
      ok: false,
      message: "Thread tickets are not configured. Use `/threadticketconfig set` first."
    };
  }

  const parentChannel =
    interaction.guild.channels.cache.get(config.threadParentChannelId) ||
    (await interaction.guild.channels.fetch(config.threadParentChannelId).catch(() => null));
  if (!parentChannel || parentChannel.type !== ChannelType.GuildText) {
    return {
      ok: false,
      message: "Configured thread parent channel is missing or not a normal text channel."
    };
  }

  const activeThreadResult = await parentChannel.threads.fetchActive().catch(() => null);
  let existingThread = null;
  for (const thread of activeThreadResult?.threads?.values() || []) {
    const ticketMeta = client.ticketMetaByChannel.get(thread.id);
    if (ticketMeta?.ticketKind === "thread" && ticketMeta.openedByUserId === interaction.user.id) {
      existingThread = thread;
      break;
    }

    if (thread.ownerId && thread.ownerId === interaction.user.id) {
      existingThread = thread;
      break;
    }
  }

  if (existingThread) {
    return {
      ok: false,
      message: `You already have an open ticket: ${existingThread}`
    };
  }

  const existingTicketTargets = await collectOpenTicketTargetsForGuild(client, interaction.guild);
  const highestExistingTicketNumber = Math.max(
    0,
    ...Array.from(existingTicketTargets.values(), (channel) => (channel?.isThread?.() ? extractTicketSequenceNumber(channel) : 0))
  );
  if (highestExistingTicketNumber > 0) {
    await setTicketCounterAtLeast(interaction.guildId, highestExistingTicketNumber).catch(() => null);
  }

  const counterResult = await getAndIncrementTicketCounter(interaction.guildId);
  const ticketNumber = counterResult.ok ? counterResult.count : 1;
  const threadName = `order-${ticketNumber}`;

  const ticketThread = await parentChannel.threads
    .create({
      name: threadName,
      autoArchiveDuration: 1440,
      type: ChannelType.PrivateThread,
      invitable: false,
      reason: `Ticket opened by ${interaction.user.tag}`
    })
    .catch(() => null);

  if (!ticketThread) {
    return {
      ok: false,
      message: "I couldn't create a private ticket thread. Check my permissions in the configured channel."
    };
  }

  const memberIdsToAdd = new Set([interaction.user.id]);
  if (config.helperUserId) {
    memberIdsToAdd.add(config.helperUserId);
  }

  const supportRoleIds = [
    ...new Set([
      ...THREAD_TICKET_AUTO_ADD_ROLE_IDS,
      ...(Array.isArray(config.supportRoleIds) ? config.supportRoleIds : []),
      ...TICKET_ALERT_ROLE_IDS
    ])
  ].filter(Boolean);
  const maxSupportMembers = 100;
  for (const roleId of supportRoleIds) {
    const role =
      interaction.guild.roles.cache.get(roleId) ||
      (await interaction.guild.roles.fetch(roleId).catch(() => null));
    if (!role?.members) continue;

    for (const [memberId] of role.members) {
      if (memberIdsToAdd.size >= maxSupportMembers) break;
      memberIdsToAdd.add(memberId);
    }

    if (memberIdsToAdd.size >= maxSupportMembers) break;
  }

  for (const memberId of memberIdsToAdd) {
    await ticketThread.members.add(memberId).catch(() => null);
  }

  await removeThreadMemberAddMessages(ticketThread, client.user?.id);

  const guildIcon = interaction.guild.iconURL({ extension: "png", size: 256 });
  const pingParts = [
    `<@${interaction.user.id}>`,
    ...TICKET_OPENING_STAFF_ROLE_IDS.map((roleId) => `<@&${roleId}>`)
  ];

  const sentControlMessage = await ticketThread.send({
    content: pingParts.join(" "),
    embeds: [buildTicketTosEmbed(guildIcon)],
    components: [buildTicketControlRow()],
    allowedMentions: {
      parse: [],
      roles: TICKET_OPENING_STAFF_ROLE_IDS,
      users: [interaction.user.id]
    }
  });

  if (typeof client.registerInteractiveMessage === "function") {
    client.registerInteractiveMessage(sentControlMessage);
  }

  const sentTosPrompt = await sendTicketTosPrompt(ticketThread, guildIcon, "thread ticket", {
    ownerId: interaction.user.id,
    pingOwner: true,
    pingStaff: true
  });
  if (sentTosPrompt && typeof client.registerInteractiveMessage === "function") {
    client.registerInteractiveMessage(sentTosPrompt);
  }

  client.ticketFlowByChannel.set(ticketThread.id, {
    stage: "waiting_tos",
    ownerId: interaction.user.id,
    selectedForm: null
  });
  client.ticketTosAcceptedChannels.delete(ticketThread.id);
  client.tosProcessedChannels.delete(ticketThread.id);
  client.ticketMetaByChannel.set(ticketThread.id, {
    ticketKind: "thread",
    openedByUserId: interaction.user.id,
    openedByTag: interaction.user.tag,
    openedAtMs: Date.now(),
    guildId: interaction.guild.id,
    channelId: ticketThread.id,
    threadParentChannelId: config.threadParentChannelId,
    transcriptChannelId: config.transcriptChannelId || TICKET_TRANSCRIPT_CHANNEL_ID,
    complianceRoleId: config.complianceRoleId || TICKET_COMPLIANCE_ROLE_ID,
    supportRoleIds,
    helperUserId: config.helperUserId || null
  });

  const dmEmbed = new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(buildTicketCreatedDmText(ticketThread, new Date()))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
  if (guildIcon) dmEmbed.setThumbnail(guildIcon);
  await interaction.user.send({ embeds: [dmEmbed] }).catch(() => null);

  return { ok: true, thread: ticketThread };
}

function memberHasAnyAllowedRole(member, allowedRoleIds) {
  if (!member) return false;

  const cachedRoles = member.roles?.cache;
  if (cachedRoles?.size) {
    return cachedRoles.some((role) => allowedRoleIds.includes(role.id));
  }

  const rawRoleIds = Array.isArray(member.roles)
    ? member.roles
    : Array.isArray(member.roles?.value)
      ? member.roles.value
      : [];

  return rawRoleIds.some((roleId) => allowedRoleIds.includes(roleId));
}

function memberHasAdminRole(member) {
  return memberHasAnyAllowedRole(member, [ADMIN_ROLE_ID]);
}

function extractUrlsFromText(text) {
  const matches = String(text || "").match(/https?:\/\/[^\s<>()]+/gi) || [];
  return [...new Set(matches.map((match) => String(match || "").replace(/[),.!?]+$/g, "").trim()).filter(Boolean))];
}

function normalizeAutomodPathname(pathname) {
  const lowered = String(pathname || "/").trim().toLowerCase() || "/";
  if (lowered === "/") return "/";
  return lowered.replace(/\/+$/g, "") || "/";
}

function isAllowedAutomodUrl(urlString) {
  try {
    const parsed = new URL(String(urlString || "").trim());
    const hostname = parsed.hostname.toLowerCase();
    const pathname = normalizeAutomodPathname(parsed.pathname);

    return AUTOMOD_ALLOWED_LINK_RULES.some((rule) => {
      const allowedHostnames = Array.isArray(rule.hostnames) ? rule.hostnames : [];
      if (!allowedHostnames.includes(hostname)) return false;

      if (rule.allowAnyPath) return true;

      const exactPaths = Array.isArray(rule.exactPaths) ? rule.exactPaths.map(normalizeAutomodPathname) : [];
      return exactPaths.includes(pathname);
    });
  } catch {
    return false;
  }
}

function isDiscordInviteUrl(urlString) {
  try {
    const parsed = new URL(String(urlString || "").trim());
    const hostname = parsed.hostname.toLowerCase();
    const pathname = String(parsed.pathname || "/").toLowerCase();
    return (
      hostname === "discord.gg" ||
      hostname === "www.discord.gg" ||
      ((hostname === "discord.com" ||
        hostname === "www.discord.com" ||
        hostname === "discordapp.com" ||
        hostname === "www.discordapp.com") &&
        pathname.startsWith("/invite/"))
    );
  } catch {
    return false;
  }
}

function isLikelyImageAttachment(attachment) {
  if (!attachment) return false;
  const contentType = String(attachment.contentType || "").toLowerCase();
  if (contentType.startsWith("image/")) return true;

  const filename = String(attachment.name || attachment.filename || "").toLowerCase();
  const extension = path.extname(filename);
  return AUTOMOD_IMAGE_EXTENSIONS.has(extension);
}

function collectAutomodInspectionText(message) {
  const parts = [String(message?.content || "")];

  for (const attachment of message?.attachments?.values?.() || []) {
    parts.push(String(attachment?.name || attachment?.filename || ""));
    parts.push(String(attachment?.url || ""));
    parts.push(String(attachment?.proxyURL || ""));
    parts.push(String(attachment?.description || ""));
  }

  return parts.join("\n");
}

function hasAutomodSuspiciousKeyword(text) {
  const normalized = String(text || "").toLowerCase();
  if (!normalized) return false;
  return AUTOMOD_SUSPICIOUS_KEYWORDS.some((keyword) => normalized.includes(keyword));
}

function getRestrictedMediaAutomodViolation(message, memberOverride = null) {
  const member = memberOverride || message?.member;
  if (!member || message?.author?.bot) return null;
  if (memberHasAdminRole(member)) return null;
  // Exempt roles take precedence in every channel, including the special media channel.
  if (memberHasAnyAllowedRole(member, AUTOMOD_EXEMPT_ROLE_IDS)) return null;

  const inCategoryTicketChannel = CATEGORY_TICKET_PARENT_IDS.has(String(message.channel?.parentId || ""));
  const inThreadTicketChannel = isThreadTicketChannel(client, message.channel);
  if (inCategoryTicketChannel || inThreadTicketChannel) {
    return null;
  }

  const inSpecialChannel = String(message.channel?.id || "") === AUTOMOD_LINK_MEDIA_CHANNEL_ID;
  const hasRestrictedRole = memberHasAnyAllowedRole(member, [AUTOMOD_RESTRICTED_ROLE_ID]);
  const inspectionText = collectAutomodInspectionText(message);
  const urls = extractUrlsFromText(inspectionText);
  const hasAnyLink = urls.length > 0;
  const hasAnyImage = [...(message.attachments?.values?.() || [])].some((attachment) => isLikelyImageAttachment(attachment));
  const hasSuspiciousKeyword = hasAutomodSuspiciousKeyword(inspectionText);
  const hasBlacklistedLink = urls.some((url) => !isAllowedAutomodUrl(url));

  if (inSpecialChannel) {
    if (hasBlacklistedLink) {
      return {
        reasonKey: "blacklisted_link",
        violationLabel: urls.some((url) => isDiscordInviteUrl(url)) ? "server links" : "links"
      };
    }

    if (hasAnyImage && hasSuspiciousKeyword) {
      return {
        reasonKey: "suspicious_image",
        violationLabel: "weird images"
      };
    }

    return null;
  }

  if (!hasRestrictedRole) return null;
  if (!hasAnyLink && !hasAnyImage) return null;

  return {
    reasonKey: hasAnyLink && hasAnyImage ? "blocked_link_and_image" : hasAnyLink ? "blocked_link" : "blocked_image",
    violationLabel: hasAnyLink && hasAnyImage ? "links or images" : hasAnyLink ? "links" : "images"
  };
}

function getRestrictedMediaAutomodAction(violationCount) {
  if (violationCount >= 4) return "ban";
  if (violationCount === 3) return "timeout";
  return "warn";
}

function buildRestrictedMediaAutomodWarningEmbed(user, violationLabel) {
  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(
      EMBED_COPY.core.automodWarningDm({
        user,
        violationLabel
      })
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildRestrictedMediaAutomodReason(message, violation, action, violationCount) {
  const channelId = String(message?.channel?.id || "unknown");
  return `Automod ${action}: ${violation.reasonKey} in channel ${channelId} (violation ${violationCount})`;
}

async function handleRestrictedMediaAutomod(message) {
  const member =
    message.member?.roles?.cache
      ? message.member
      : await message.guild.members.fetch(message.author.id).catch(() => null);
  const violation = getRestrictedMediaAutomodViolation(message, member);
  if (!violation) return false;

  await message.delete().catch(() => null);

  const nowMs = Date.now();
  const currentState = await getAutomodEscalationState(message.guild.id, message.author.id);
  const nextViolationCount = Math.max(0, Number.parseInt(currentState?.violationCount, 10) || 0) + 1;
  const nextAction = getRestrictedMediaAutomodAction(nextViolationCount);

  await message.author
    .send({
      embeds: [buildRestrictedMediaAutomodWarningEmbed(message.author, violation.violationLabel)]
    })
    .catch(() => null);

  const targetMember = member;

  let resolvedAction = nextAction;
  let timeoutEndsAtMs = Math.max(0, Number.parseInt(currentState?.timeoutEndsAtMs, 10) || 0);
  let timedOutAtMs = Math.max(0, Number.parseInt(currentState?.timedOutAtMs, 10) || 0);
  let bannedAtMs = Math.max(0, Number.parseInt(currentState?.bannedAtMs, 10) || 0);

  if (nextAction === "timeout") {
    if (targetMember?.id !== message.guild.ownerId && targetMember?.moderatable) {
      try {
        await targetMember.timeout(
          AUTOMOD_TIMEOUT_MS,
          buildRestrictedMediaAutomodReason(message, violation, nextAction, nextViolationCount)
        );
        timedOutAtMs = nowMs;
        timeoutEndsAtMs = nowMs + AUTOMOD_TIMEOUT_MS;
      } catch (error) {
        resolvedAction = "timeout_failed";
        console.warn("[RestrictedMediaAutomod] Failed to timeout user:", error?.message || error);
      }
    } else {
      resolvedAction = "timeout_failed";
    }
  } else if (nextAction === "ban") {
    if (targetMember?.id !== message.guild.ownerId && targetMember?.bannable) {
      try {
        await message.guild.members.ban(message.author.id, {
          reason: buildRestrictedMediaAutomodReason(message, violation, nextAction, nextViolationCount),
          deleteMessageSeconds: 0
        });
        bannedAtMs = nowMs;
      } catch (error) {
        resolvedAction = "ban_failed";
        console.warn("[RestrictedMediaAutomod] Failed to ban user:", error?.message || error);
      }
    } else {
      resolvedAction = "ban_failed";
    }
  }

  await upsertAutomodEscalationState({
    guildId: message.guild.id,
    userId: message.author.id,
    violationCount: nextViolationCount,
    lastViolationAtMs: nowMs,
    lastAction: resolvedAction,
    timeoutEndsAtMs,
    timedOutAtMs,
    bannedAtMs,
    updatedAtMs: nowMs
  }).catch(() => null);

  return true;
}

function getBnsifyCustomStatusText(presence) {
  const activities = presence?.activities || [];
  console.log(`[VanityDebug] getBnsifyCustomStatusText: ${activities.length} activities`);
  activities.forEach((act, i) => {
    console.log(`[VanityDebug] Activity ${i}: type=${act?.type}, typeName=${Object.keys(ActivityType).find(k => ActivityType[k] === act?.type)}, state="${act?.state}"`);
  });
  const result = (
    presence?.activities
      ?.filter((activity) => activity?.type === ActivityType.Custom && activity.state)
      ?.map((activity) => activity.state)
      ?.join(" ")
      ?.toLowerCase()
      ?.replace(/[\u200b-\u200d\ufeff]/g, "") || ""
  );
  console.log(`[VanityDebug] Extracted status text: "${result}"`);
  return result;
}

function getMatchedBnsifyKeyword(text) {
  const normalized = String(text || "")
    .toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, "");
  if (!normalized) return null;

  return BNSIFY_PROMO_KEYWORDS.find((keyword) => normalized.includes(keyword)) || null;
}

function buildBnsifyRewardEmbed(member) {
  const username = member?.user?.username || member?.user?.tag || "someone";
  const rewardChannelMention = SERVER_CONFIG.channels.bnsifyReward
    ? `<#${SERVER_CONFIG.channels.bnsifyReward}>`
    : "*(reward channel not configured)*";
  const description =
    `‧₊˚ <a:nwerdi_dns:1476477370889273344> ❥・**Repping** ♡ˎˊ˗ <:000:1480915559691452607><:000:1480915567744520273> 
︵♡︵⸝⸝︵ <a:nwnwerdi_dnserdi:1494158355491717324> ︵⸝⸝︵♡︵

<:nwerdi_dns:1476589524854509711>  ${username} is repping!
<:clingfy_dns:1476589571763470359> check ${rewardChannelMention} <a:nwerdi_dns:1490186283388108902>  
⸝⸝ <:nwerdi_dns:1476592669697507338> <a:nwerdi_dns:1476620175209140405><a:nwerdi_dns:1476620206469287981>   <a:nwerdi_dns:1476620441908154429>  <:dns_nwerdi:1493794114427289670>  
<a:dnnwerdi_dnss_bnsify:1476743418465222798><a:dnnwerdi_dnss_bnsify:1476743418465222798><a:dnnwerdi_dnss_bnsify:1476743418465222798><a:dnnwerdi_dnss_bnsify:1476743418465222798><a:dnnwerdi_dnss_bnsify:1476743418465222798><a:dnnwerdi_dnss_bnsify:1476743418465222798><a:dnnwerdi_dnss_bnsify:1476743418465222798><a:dnnwerdi_dnss_bnsify:1476743418465222798><a:dnnwerdi_dnss_bnsify:1476743418465222798><a:dnnwerdi_dnss_bnsify:1476743418465222798>`;

  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setThumbnail(
      "https://cdn.discordapp.com/attachments/1488589094987759676/1491963581619769414/image.png?ex=69d99add&is=69d8495d&hm=380a43c82796823094a066589a15dd102d7b42d9d510677b90f2f2a6e64c5279&"
    )
    .setDescription(description);
}

function buildTicketResetNoticeEmbed() {
  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(
      `<a:dns_bnsify:1490186330150277160> ﹒ ꒰ update notice ꒱ ﹒ <a:dns_bnsify:1490186330150277160>\n` +
        `<:dns_bow_bnsify:1480915298293911593><:dns_bow_bnsify:1480915304661123145>\n\n` +
        `## Due to updating the Bot, Ticket properties have been reset, please use the accept button in your ticket to continue.\n\n` +
        `<a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798><a:dns_bnsify:1476743418465222798>`
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

async function sendTicketResetStartupNotice(client) {
  const targetGuilds = guildId
    ? [client.guilds.cache.get(guildId)].filter(Boolean)
    : Array.from(client.guilds.cache.values());

  for (const guild of targetGuilds) {
    const channels = await guild.channels.fetch().catch(() => null);
    if (!channels) continue;

    for (const channel of channels.values()) {
      if (!isOpenCategoryTicketChannel(channel)) continue;

      await channel.send({ embeds: [buildTicketResetNoticeEmbed()] }).catch(() => null);
    }
  }
}

async function announceBnsifyReward(member) {
  const announceChannel =
    member.guild.channels.cache.get(BNSIFY_PROMO_ANNOUNCE_CHANNEL_ID) ||
    (await member.guild.channels.fetch(BNSIFY_PROMO_ANNOUNCE_CHANNEL_ID).catch(() => null));
  if (!announceChannel?.isTextBased()) return;

  await announceChannel
    .send({
      content: `<@${member.id}>`,
      embeds: [buildBnsifyRewardEmbed(member)],
      allowedMentions: { users: [member.id], roles: [], repliedUser: false }
    })
    .catch(() => null);
}

async function syncBnsifyRewardForMember(member, userSnapshot = null, presenceSnapshot = null) {
  if (!ENABLE_BNSIFY_VANITY_DETECTION) return;
  console.log(`[VanityDebug] syncBnsifyRewardForMember called for ${member?.user?.tag} (${member?.id})`);
  if (!member || member.user?.bot) {
    console.log(`[VanityDebug] Skipping: member=${!!member}, bot=${member?.user?.bot}`);
    return;
  }

  const guildKey = String(member.guild?.id || "").trim();
  const userKey = String(member.id || "").trim();
  console.log(`[VanityDebug] guildKey=${guildKey}, userKey=${userKey}`);
  if (!guildKey || !userKey) {
    console.log(`[VanityDebug] Missing keys, returning`);
    return;
  }

  const effectivePresence = presenceSnapshot || member.presence || null;
  const hasRole = member.roles?.cache?.has(BNSIFY_PROMO_ROLE_ID) === true;
  const isOffline = !effectivePresence || effectivePresence.status === "offline";
  console.log(`[VanityDebug] hasRole=${hasRole}, isOffline=${isOffline}, presenceStatus=${effectivePresence?.status}`);

  const sourceText = getBnsifyCustomStatusText(effectivePresence);
  const matchedKeyword = getMatchedBnsifyKeyword(sourceText);
  const qualifies = Boolean(matchedKeyword);
  console.log(`[VanityDebug] sourceText="${sourceText}", matchedKeyword="${matchedKeyword}", qualifies=${qualifies}`);

  const trackedState = await hasBnsifyTrackedUser(guildKey, userKey);
  const isTracked = trackedState === true;
  console.log(`[VanityDebug] isTracked=${isTracked} (trackedState=${trackedState})`);

  if (qualifies) {
    console.log(`[VanityDebug] User QUALIFIES! Processing reward...`);
    if (!hasRole) {
      console.log(`[VanityDebug] Adding role ${BNSIFY_PROMO_ROLE_ID}`);
      await member.roles.add(BNSIFY_PROMO_ROLE_ID, "Granted automatically for vanity keyword in custom status").catch((e) => {
        console.error(`[VanityDebug] Failed to add role:`, e?.message);
      });
    }

    if (isTracked) {
      console.log(`[VanityDebug] Already tracked, skipping announcement`);
      return;
    }

    console.log(`[VanityDebug] Adding to DB...`);
    const trackResult = await addBnsifyTrackedUser(guildKey, userKey);
    console.log(`[VanityDebug] DB result: ok=${trackResult?.ok}, inserted=${trackResult?.inserted}`);
    if (!trackResult?.ok || !trackResult.inserted) {
      console.log(`[VanityDebug] DB insert failed or duplicate, returning`);
      return;
    }

    console.log(`[VanityDebug] Sending announcement...`);
    await announceBnsifyReward(member);
    console.log(`[VanityDebug] Done!`);
    return;
  }

  if (isOffline) {
    console.log(`[VanityDebug] User is offline, skipping removal checks`);
    return;
  }

  if (isTracked) {
    console.log(`[VanityDebug] Removing from DB (no longer qualifies)`);
    await removeBnsifyTrackedUser(guildKey, userKey);
  }

  if (hasRole) {
    console.log(`[VanityDebug] Removing role (no longer qualifies)`);
    await member.roles
      .remove(BNSIFY_PROMO_ROLE_ID, "Removed automatically because vanity keyword is no longer in custom status")
      .catch((e) => {
        console.error(`[VanityDebug] Failed to remove role:`, e?.message);
      });
  }

  console.log(`[VanityDebug] Does not qualify, done`);
}

async function runStartupBnsifySweep(client) {
  if (!ENABLE_BNSIFY_VANITY_DETECTION) return;
  console.log(`[VanityDebug] Starting vanity sweep...`);
  const targetGuilds = guildId
    ? [client.guilds.cache.get(guildId)].filter(Boolean)
    : Array.from(client.guilds.cache.values());

  console.log(`[VanityDebug] Target guilds: ${targetGuilds.length}`);

  for (const guild of targetGuilds) {
    console.log(`[VanityDebug] Fetching members for guild: ${guild.name} (${guild.id})`);
    const members = await guild.members.fetch().catch((e) => {
      console.error(`[VanityDebug] Failed to fetch members:`, e?.message);
      return null;
    });
    if (!members) {
      console.log(`[VanityDebug] No members fetched`);
      continue;
    }
    console.log(`[VanityDebug] Fetched ${members.size} members`);

    let processed = 0;
    for (const member of members.values()) {
      if (member.user?.bot) continue;
      processed++;
      await syncBnsifyRewardForMember(member).catch(() => null);
    }
    console.log(`[VanityDebug] Processed ${processed} non-bot members`);
  }
  console.log(`[VanityDebug] Sweep complete`);
}

const token = process.env.DISCORD_TOKEN;
const guildId = process.env.GUILD_ID;
if (!token) {
  throw new Error("Missing DISCORD_TOKEN in environment variables.");
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.GuildInvites
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction]
});

async function updateMemberCountPresence() {
  if (!client.user) return;

  let targetGuild = guildId ? client.guilds.cache.get(guildId) : null;
  if (!targetGuild && guildId) {
    targetGuild = await client.guilds.fetch(guildId).catch(() => null);
  }
  if (!targetGuild) {
    targetGuild = client.guilds.cache.first() ?? null;
  }

  const memberCount = targetGuild?.memberCount ?? 0;
  client.user.setPresence({
    activities: [
      {
        name: `${memberCount} members on .gg/wishie`,
        type: ActivityType.Streaming,
        url: process.env.BOT_STREAM_URL || "https://www.twitch.tv/discord"
      }
    ],
    status: "online"
  });
}

function buildMemberCountVoiceChannelName(memberCount) {
  const safeCount = Number.isSafeInteger(memberCount) && memberCount >= 0 ? memberCount : 0;
  return `♡ᣟৎ˳﹒${String(safeCount).padStart(4, "0")}`;
}

async function syncMemberCountVoiceChannel(client) {
  const targetGuild = guildId
    ? client.guilds.cache.get(guildId) || (await client.guilds.fetch(guildId).catch(() => null))
    : client.guilds.cache.first() ?? null;
  if (!targetGuild) return;

  const channel =
    targetGuild.channels.cache.get(MEMBER_COUNT_VOICE_CHANNEL_ID) ||
    (await targetGuild.channels.fetch(MEMBER_COUNT_VOICE_CHANNEL_ID).catch(() => null));
  if (!channel || typeof channel.setName !== "function") return;

  const targetName = buildMemberCountVoiceChannelName(targetGuild.memberCount ?? 0);
  if (channel.name === targetName) return;

  await channel.setName(targetName, "Auto-sync server member count").catch(() => null);
}

async function sendMemberJoinPings(member) {
  if (!member?.guild || !member.id || member.user?.bot) return;

  for (const channelId of MEMBER_JOIN_PING_CHANNEL_IDS) {
    const channel =
      member.guild.channels.cache.get(channelId) ||
      (await member.guild.channels.fetch(channelId).catch(() => null));
    if (!channel?.isTextBased?.() || typeof channel.send !== "function") continue;

    const pingMessage = await channel
      .send({
        content: `<@${member.id}>`,
        allowedMentions: {
          parse: [],
          users: [member.id],
          roles: [],
          repliedUser: false
        }
      })
      .catch((error) => {
        console.warn(
          `[MemberJoinPing] Failed to ping ${member.id} in channel ${channelId}:`,
          error?.message || error
        );
        return null;
      });

    if (pingMessage) {
      scheduleTemporaryMessageDeletion(pingMessage, MEMBER_JOIN_PING_DELETE_AFTER_MS);
    }
  }
}

client.commands = new Collection();
/** roleall: keyed by ephemeral message id (survives duplicate module loads). */
client.roleallPending = new Map();
client.interactiveMessages = new Map();
client.tosProcessedChannels = new Set();
client.ticketTosAcceptedChannels = new Set();
client.ticketFlowByChannel = new Map();
client.ticketMetaByChannel = new Map();
client.ticketOrderWorkflowByChannel = new Map();
client.threadTicketConfigs = new Map();
/** join tracking: keyed by guildId:memberId, stores join timestamp for 10-min leave-ban detection */
client.joinTrackingByMember = new Map();
client.countingState = new Map();
client.countingStateLoaded = false;
client.autoResponses = new Map();
client.autoResponsesLoaded = false;
client.autoResponseCooldowns = new Map();
client.ticketAccessRoleConfigs = new Map();
client.ticketAccessRoleConfigsLoaded = false;
client.ticketAccessRoleConfigsLoadPromise = null;
client.stickyMessages = new Map();
client.stickyMessagesLoaded = false;
client.stickyRefreshTasks = new Map();
client.guessNumberGames = new Map();
client.afkUsersByGuild = new Map();
client.autoreactRules = new Map();
client.autoreactAllChannels = new Set();
client.messageCountCache = new Map();
client.trackedChannelCounterOverrides = new Map();
client.messageCountSyncTasks = new Map();
client.messageCountDirtyChannels = new Set();
client.ensureAutoResponsesLoaded = () => loadAutoResponsesFromDatabase(client);
client.ensureStickyMessagesLoaded = () => loadStickyMessagesFromDatabase(client);
client.refreshStickyMessageForChannel = (channel) => refreshStickyMessageForChannel(client, channel);
client.createAndSendTicketTranscript = (ticketChannel, closureInfo = {}) =>
  createAndSendTicketTranscript(client, ticketChannel, closureInfo);
client.clearTicketRuntimeState = (channelId) => clearTicketRuntimeState(client, channelId);
client.registerInteractiveMessage = (message) => {
  if (!message?.id || !message?.channelId) return;
  if (!message.components?.length) return;
  client.interactiveMessages.set(message.id, { channelId: message.channelId });
};

async function refreshInteractiveMessages() {
  for (const [messageId, info] of client.interactiveMessages) {
    try {
      const channel = client.channels.cache.get(info.channelId) || (await client.channels.fetch(info.channelId));
      if (!channel?.isTextBased()) {
        client.interactiveMessages.delete(messageId);
        continue;
      }

      const message = await channel.messages.fetch(messageId).catch(() => null);
      if (!message || !message.components?.length) {
        client.interactiveMessages.delete(messageId);
        continue;
      }

      const components = message.components.map((row) => ActionRowBuilder.from(row));
      await message.edit({ components });
    } catch {
      // Ignore per-message refresh failures.
    }
  }
}

for (const [commandName, command] of collectRuntimeCommands(path.join(__dirname, "src", "commands"))) {
  client.commands.set(commandName, command);
}

client.once("clientReady", async () => {
  console.log(`Logged in as ${client.user.tag}`);
  await verifyPanelModule.ensureVerifyReaction(client).catch((error) => {
    console.warn("[VerifyReaction] Failed to place the verification reaction:", error?.message || error);
  });
  await updateMemberCountPresence();
  await syncMemberCountVoiceChannel(client).catch((err) => {
    console.warn("[MemberCountVoice] Failed to sync member count channel:", err?.message || err);
  });
  const initializedDb = await initializeStateStore();
  if (initializedDb) {
    const dbName = initializedDb.databaseName || process.env.MONGODB_DB_NAME || "unknown";
    console.log(`[Startup] Database connection status: OK (db: ${dbName})`);
  } else {
    console.warn("[Startup] Database connection status: NOT CONNECTED (running in fallback mode)");
  }
  if (initializedDb) {
    await Promise.all(
      Array.from(client.guilds.cache.values(), (guild) =>
        syncAllVouchTotals(guild, { preserveStoredTotals: true }).catch((err) => {
          console.warn(`[VouchCounter] Failed to restore saved channel totals for guild ${guild.id}:`, err?.message || err);
          return null;
        })
      )
    );
  }
  await orderModule.syncExistingOrderCards(client).catch((error) => {
    console.warn("[OrderQueue] Failed to migrate existing queue cards:", error?.message || error);
  });
  await loadCountingStateFromDatabase(client);
  await loadAutoResponsesFromDatabase(client);
  await ticketAccessModule.ensureTicketAccessRoleConfigsLoaded(client);
  await loadThreadTicketConfigsFromDatabase(client);
  await syncOpenCategoryTicketPermissions(client).catch((err) => {
    console.warn("[TicketPermissions] Failed to sync existing tickets:", err?.message || err);
  });
  await loadStickyMessagesFromDatabase(client);
  await loadTrackedChannelCounterOverridesFromDatabase(client);
    await Promise.all(
      Array.from(MESSAGE_COUNT_CHANNEL_LAYOUTS.keys(), (trackedChannelId) =>
        syncMessageCountChannelName(client, trackedChannelId, { forceRecount: true }).catch(() => null)
      )
    );
  if (typeof giveawayModule.initializeGiveawayStore === "function") {
    await giveawayModule.initializeGiveawayStore(client);
  }

  await initializeInviteCaches(client).catch((err) => {
    console.warn("[InviteTracker] Failed to initialize invite caches:", err?.message || err);
  });

  if (ENABLE_BNSIFY_VANITY_DETECTION) {
    await runStartupBnsifySweep(client).catch((err) => {
      console.warn("[BnsifySweep] Failed to run startup sweep:", err?.message || err);
    });
  }

  await normalizeExistingLevelRewardRoles(client).catch((err) => {
    console.warn("[LevelRoles] Failed to normalize stacked level roles:", err?.message || err);
  });

  await bootstrapTicketTosAcceptanceState(client).catch(() => null);
  await bootstrapTicketQueueState(client).catch(() => null);
  await sendMemberDiaryRulesNoticeOnce(client).catch(() => null);
  if (ENABLE_TICKET_RESET_STARTUP_NOTICE) {
    await sendTicketResetStartupNotice(client).catch(() => null);
  }

  if (!guildId) {
    console.warn("Slash command auto-deploy skipped: GUILD_ID is not set in .env");
  } else {
    try {
      const app = client.application ?? (await client.fetchApplication());
      const appId = app.id;

      const rest = new REST({ version: "10" }).setToken(token);
      const body = Array.from(client.commands.values()).map((cmd) => cmd.data.toJSON());
      const digest = computeSlashCommandsDigest(body);
      const deployNoticeKey = `slash_commands_deployed_v2:${guildId}:${digest}`;
      const alreadyDeployed = (await hasStartupNoticeBeenSent(deployNoticeKey)) === true;

      if (alreadyDeployed) {
        console.log(`Slash commands unchanged (digest ${digest}); skipping auto-deploy.`);
      } else {
        console.log(`Deploying ${body.length} slash command(s) to guild ${guildId}...`);
        await rest.put(Routes.applicationGuildCommands(appId, guildId), { body });
        await markStartupNoticeSent(deployNoticeKey, {
          guildId,
          commandCount: body.length,
          digest
        }).catch(() => false);
        console.log("Slash commands deployed successfully.");
      }
    } catch (err) {
      console.error("Failed to auto-deploy slash commands:", err);
    }
  }

  setInterval(() => {
    refreshInteractiveMessages().catch(() => null);
  }, INTERACTIVE_REFRESH_MS);

  setInterval(() => {
    syncMemberCountVoiceChannel(client).catch(() => null);
  }, MEMBER_COUNT_VOICE_CHANNEL_REFRESH_MS);

  if (ENABLE_BNSIFY_VANITY_DETECTION) {
    setInterval(() => {
      const targetGuilds = guildId
        ? [client.guilds.cache.get(guildId)].filter(Boolean)
        : Array.from(client.guilds.cache.values());

      Promise.all(
        targetGuilds.map(async (guild) => {
          const members = await guild.members.fetch().catch(() => null);
          if (!members) return;

          for (const member of members.values()) {
            if (member.user?.bot) continue;
            if (!member.roles.cache.has(BNSIFY_PROMO_ROLE_ID) && !member.presence?.activities?.length) continue;
            await syncBnsifyRewardForMember(member).catch(() => null);
          }
        })
      ).catch(() => null);
    }, BNSIFY_PROMO_RECHECK_MS);
  }
});

client.on("guildMemberAdd", async (member) => {
  if (guildId && member.guild.id !== guildId) return;

  const trackKey = `${member.guild.id}:${member.id}`;
  client.joinTrackingByMember.set(trackKey, Date.now());

  await updateMemberCountPresence();
  await syncMemberCountVoiceChannel(client).catch(() => null);
  await sendMemberJoinPings(member);
  if (ENABLE_BNSIFY_VANITY_DETECTION) {
    await syncBnsifyRewardForMember(member).catch(() => null);
  }

  const welcomeDmText = MEMBER_WELCOME_DM_TEXT.replace(/\{guild\.name\}/gi, member.guild.name);
  const welcomeEmbed = new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(welcomeDmText)
    .setFooter({ text: EMBED_COPY.shared.footers.default });

  await member.send({ embeds: [welcomeEmbed] }).catch(() => null);
});

client.on("guildMemberRemove", async (member) => {
  if (guildId && member.guild.id !== guildId) return;

  const trackKey = `${member.guild.id}:${member.id}`;
  const joinTimestamp = client.joinTrackingByMember.get(trackKey);
  const leftAtMs = Date.now();
  const memberWasAdmin = memberHasAdminRole(member);

  if (joinTimestamp) {
    const timeInGuildMs = leftAtMs - joinTimestamp;
    if (!memberWasAdmin && timeInGuildMs <= JOIN_LEAVE_BAN_WINDOW_MS) {
      const banReason = "Joined and left within 10 minutes";
      try {
        const user = await client.users.fetch(member.id).catch(() => null);
        if (user) {
          await user.send({
            content: "you got banned for being an idiot to join and leave again"
          }).catch(() => null);
        }
        await member.guild.bans.create(member.id, {
          reason: banReason,
          deleteMessageSeconds: 0
        });
        console.log(`[JoinLeaveBan] Banned ${member.id} for leaving within ${Math.round(timeInGuildMs / 1000)}s of joining`);
      } catch (banErr) {
        console.warn(`[JoinLeaveBan] Failed to ban ${member.id}:`, banErr?.message || banErr);
      }
    }
    client.joinTrackingByMember.delete(trackKey);
  }

  await updateMemberCountPresence();
  await syncMemberCountVoiceChannel(client).catch(() => null);

  await registerInviteLeave({
    guildId: member.guild.id,
    memberId: member.id,
    leftAtMs
  }).catch((err) => {
    console.warn("[InviteTracker] Leave tracking failed:", err?.message || err);
  });
});

client.on("inviteCreate", async (invite) => {
  if (!invite?.guild) return;
  if (guildId && invite.guild.id !== guildId) return;

  const cacheStore = getInviteCacheStore(client);
  const snapshot = cacheStore.get(invite.guild.id);
  if (!snapshot) return;

  const normalized = normalizeInviteSnapshotEntry(invite);
  if (normalized) {
    snapshot.set(normalized.code, normalized);
  }
});

client.on("inviteDelete", async (invite) => {
  if (!invite?.guild) return;
  if (guildId && invite.guild.id !== guildId) return;

  const cacheStore = getInviteCacheStore(client);
  const snapshot = cacheStore.get(invite.guild.id);
  if (!snapshot) return;

  const code = String(invite?.code || "").trim();
  if (code) {
    snapshot.delete(code);
  }
});

client.on("userUpdate", async (_oldUser, newUser) => {
  if (!ENABLE_BNSIFY_VANITY_DETECTION) return;
  const targetGuilds = guildId
    ? [client.guilds.cache.get(guildId)].filter(Boolean)
    : Array.from(client.guilds.cache.values());

  for (const guild of targetGuilds) {
    const member = guild.members.cache.get(newUser.id) || (await guild.members.fetch(newUser.id).catch(() => null));
    if (!member) continue;
    await syncBnsifyRewardForMember(member, newUser).catch(() => null);
  }
});

client.on("presenceUpdate", async (oldPresence, newPresence) => {
  if (!ENABLE_BNSIFY_VANITY_DETECTION) return;
  const member = newPresence?.member || oldPresence?.member || null;
  if (!member) {
    console.log("[VanityDebug] presenceUpdate: no member");
    return;
  }
  if (member.user?.bot) {
    console.log(`[VanityDebug] Skipping bot: ${member.user.tag}`);
    return;
  }
  if (guildId && member.guild.id !== guildId) {
    console.log(`[VanityDebug] Wrong guild: ${member.guild.id}`);
    return;
  }

  console.log(`[VanityDebug] Processing presence update for ${member.user.tag} (${member.id})`);
  const activities = newPresence?.activities || [];
  console.log(`[VanityDebug] Activities count: ${activities.length}`);
  activities.forEach((act, i) => {
    console.log(`[VanityDebug] Activity ${i}: type=${act?.type}, name=${act?.name}, state=${act?.state}`);
  });

  await syncBnsifyRewardForMember(member, null, newPresence).catch((err) => {
    console.error(`[VanityDebug] Error in syncBnsifyRewardForMember:`, err?.message || err);
  });
});

client.on("guildMemberUpdate", async (oldMember, newMember) => {
  if (!ENABLE_BNSIFY_VANITY_DETECTION) return;
  const member = newMember || oldMember;
  if (!member) return;
  if (guildId && member.guild.id !== guildId) return;

  await syncBnsifyRewardForMember(member).catch(() => null);
});

client.on("messageCreate", async (message) => {
  if (!message.guild) return;

  const contentTrimmed = String(message.content || "").trim();
  const contentLower = contentTrimmed.toLowerCase();
  const autoResponseSourceText = collectMessageContentAndEmbedText(message);

  const isBlankAutoResponseCommand =
    !message.author.bot && contentLower === BLANK_AUTORESPONSE_COMMAND;
  const isDividerAutoResponseCommand =
    !message.author.bot && contentLower === DIVIDER_AUTORESPONSE_COMMAND;

  if (isBlankAutoResponseCommand || isDividerAutoResponseCommand) {
    await message.delete().catch(() => null);
  }

  if (isBlankAutoResponseCommand) {
    await message.channel
      .send({
        content: BLANK_MESSAGE_CONTENT,
        allowedMentions: { parse: [], roles: [], users: [], repliedUser: false }
      })
      .catch(() => null);
    return;
  }

  if (isDividerAutoResponseCommand) {
    await message.channel
      .send({
        files: [new AttachmentBuilder(DIVIDER_IMAGE_PATH, { name: "divider.png" })]
      })
      .catch(() => null);
    return;
  }

  if (!message.author.bot) {
    const handledRestrictedMediaAutomod = await handleRestrictedMediaAutomod(message);
    if (handledRestrictedMediaAutomod) return;
  }

  const trackedMessageCountLayout = getTrackedChannelLayout(message.channel.id);
  if (trackedMessageCountLayout) {
    const cachedCount = client.messageCountCache?.get(message.channel.id);
    const countDelta = shouldCountTrackedChannelMessage(message, trackedMessageCountLayout) ? 1 : 0;
    const trackedOverride = getTrackedChannelCounterOverride(client, message.channel.id);
    if (countDelta > 0 && Number.isSafeInteger(trackedOverride) && trackedOverride >= 0) {
      setTrackedChannelCounterOverride(client, message.channel.id, trackedOverride + countDelta).catch(() => null);
    } else if (countDelta > 0 && Number.isSafeInteger(cachedCount) && cachedCount >= 0) {
      client.messageCountCache.set(message.channel.id, cachedCount + 1);
    }
    if (countDelta > 0) {
      syncMessageCountChannelName(client, message.channel.id).catch(() => null);
    }
  }

  if (!message.author.bot) {
    const xpMultiplier =
      ENABLE_BNSIFY_VANITY_DETECTION && message.member?.roles?.cache?.has(BNSIFY_PROMO_ROLE_ID) ? 1.05 : 1;
    awardUserMessageXp(message.guild.id, message.author.id, {
      messageContent: contentTrimmed,
      isActiveChannel: isActiveXpBonusChannel(message.channel),
      xpMultiplier,
      nowMs: Date.now()
    })
      .then(async (levelingEvent) => {
        if (!levelingEvent) return;

        if (levelingEvent.leveledUp && message.member) {
          syncLevelRewardRoles(message.member, levelingEvent.level).catch(() => null);
        }

        const levelEmbeds = [];
        if (levelingEvent.leveledUp) {
          levelEmbeds.push(buildLevelUpEmbed(message.author, levelingEvent));
        }
        if (levelingEvent.streakOngoing) {
          levelEmbeds.push(buildStreakOngoingEmbed(message.author, levelingEvent.streakCount));
        }

        if (!levelEmbeds.length) return;

        const sentLevelMessage = await message.channel.send({ embeds: levelEmbeds }).catch(() => null);
        if (sentLevelMessage) {
          scheduleTemporaryMessageDeletion(sentLevelMessage, LEVEL_NOTIFICATION_DELETE_AFTER_MS);
        }
      })
      .catch(() => null);
  }

  if (!message.author.bot) {
    const guildAfkMap = getGuildAfkMap(client, message.guild.id);
    const afkCommandMatch = contentTrimmed.match(/^\.afk(?:\s+(.+))?$/i);

    if (afkCommandMatch) {
      const reason = String(afkCommandMatch[1] || "").trim();
      if (!reason) {
        await message.channel
          .send({ embeds: [buildAfkErrorEmbed("Usage: `.afk <reason>`")] })
          .catch(() => null);
        return;
      }

      const trimmedReason = reason.slice(0, AFK_REASON_MAX_LENGTH);
      guildAfkMap.set(message.author.id, {
        reason: trimmedReason,
        sinceMs: Date.now()
      });

      await message.channel
        .send({ embeds: [buildAfkSetEmbed(message.author, trimmedReason)] })
        .catch(() => null);
      return;
    }

    if (guildAfkMap.has(message.author.id)) {
      guildAfkMap.delete(message.author.id);
    }

    if (message.mentions.users.size > 0) {
      const afkMentions = [];

      for (const [mentionedUserId, mentionedUser] of message.mentions.users) {
        if (mentionedUserId === message.author.id) continue;

        const afkInfo = guildAfkMap.get(mentionedUserId);
        if (!afkInfo?.sinceMs) continue;

        afkMentions.push({
          user: mentionedUser,
          reason: String(afkInfo.reason || "No reason provided."),
          sinceUnix: Math.floor(afkInfo.sinceMs / 1000)
        });

        if (afkMentions.length >= 5) break;
      }

      if (afkMentions.length > 0) {
        await message.channel.send({ embeds: [buildAfkMentionEmbed(afkMentions)] }).catch(() => null);
      }
    }
  }

  if (!message.author.bot && contentTrimmed) {
    const guessGameKey = `${message.guild.id}:${message.channel.id}`;
    const activeGame = client.guessNumberGames?.get(guessGameKey);
    if (activeGame) {
      const guessedNumber = parseCountingNumber(contentTrimmed);
      if (guessedNumber !== null) {
        const upTo = Number.parseInt(activeGame.upTo, 10) || 1;
        const answer = Number.parseInt(activeGame.number, 10);

        if (guessedNumber < 1 || guessedNumber > upTo) {
          await message.channel
            .send({
              embeds: [
                buildGuessNumberHintEmbed({
                  user: message.author,
                  guess: guessedNumber,
                  hint: `choose a number between 1 and ${upTo}`,
                  upTo
                })
              ]
            })
            .catch(() => null);
          return;
        }

        activeGame.attempts = Number(activeGame.attempts || 0) + 1;

        if (guessedNumber === answer) {
          client.guessNumberGames.delete(guessGameKey);
          await message.channel
            .send({
              embeds: [
                buildGuessNumberWinEmbed({
                  winnerUser: message.author,
                  hostId: String(activeGame.hostId || message.author.id),
                  answer,
                  attempts: activeGame.attempts
                })
              ]
            })
            .catch(() => null);
          return;
        }

        const hint = guessedNumber < answer ? "higher" : "lower";
        await message.channel
          .send({
            embeds: [
              buildGuessNumberHintEmbed({
                user: message.author,
                guess: guessedNumber,
                hint,
                upTo
              })
            ]
          })
          .catch(() => null);
        return;
      }
    }
  }

  if (message.author.id !== client.user?.id) {
    if (!client.autoResponsesLoaded) {
      await loadAutoResponsesFromDatabase(client);
    }
    await handleAutoResponseMessage(message, client, autoResponseSourceText).catch((error) => {
      console.warn("[AutoResponder] Failed to process message:", error?.message || error);
    });
  }

  if (message.author.id !== client.user?.id) {
    if (!client.stickyMessagesLoaded) {
      await loadStickyMessagesFromDatabase(client);
    }

    const hasStickyInChannel = Boolean(client.stickyMessages.get(message.guild.id)?.get(message.channel.id));
    if (hasStickyInChannel) {
      await refreshStickyMessageForChannel(client, message.channel);
    }
  }

  if (contentLower.startsWith(".autoreact")) {
    if (message.author.bot) return;
    if (!memberHasAnyAllowedRole(message.member, PANEL_ACCESS_ROLE_IDS)) {
      await message.delete().catch(() => null);
      await message.author
        .send("You do not have permission to use `.autoreact`. Required role is missing.")
        .catch(() => null);
      return;
    }

    const addMatch = contentTrimmed.match(/^\.autoreact\s+add\s+(\S+)\s+(.+)$/i);
    const addChannelMatch = contentTrimmed.match(/^\.autoreact\s+add\s+(\d{17,20})$/i);
    const removeMatch = contentTrimmed.match(/^\.autoreact\s+remove\s+(\S+)$/i);
    if (!addMatch && !addChannelMatch && !removeMatch) {
      await message.delete().catch(() => null);
      const usageMsg = await message.channel
        .send(
          "Usage: `.autoreact add <triggerword> <emoji>` or `.autoreact add <channelid>` or `.autoreact remove <triggerword|channelid>`"
        )
        .catch(() => null);
      if (usageMsg) {
        setTimeout(() => usageMsg.delete().catch(() => null), 7000);
      }
      return;
    }

    if (addChannelMatch) {
      const channelId = addChannelMatch[1];
      const channelExists =
        message.guild.channels.cache.has(channelId) ||
        (await message.guild.channels.fetch(channelId).catch(() => null));
      if (!channelExists) {
        await message.delete().catch(() => null);
        const invalidChannelMsg = await message.channel
          .send("Invalid channel ID. Please provide a channel from this server.")
          .catch(() => null);
        if (invalidChannelMsg) {
          setTimeout(() => invalidChannelMsg.delete().catch(() => null), 7000);
        }
        return;
      }

      client.autoreactAllChannels.add(channelId);
      await message.delete().catch(() => null);
      const okChannelMsg = await message.channel
        .send(`Autoreact channel added: every message in <#${channelId}> will auto-react.`)
        .catch(() => null);
      if (okChannelMsg) {
        setTimeout(() => okChannelMsg.delete().catch(() => null), 7000);
      }
      return;
    }

    if (removeMatch) {
      const target = removeMatch[1].toLowerCase();
      const removedRule = client.autoreactRules.delete(target);
      const removedChannel = /^\d{17,20}$/.test(target)
        ? client.autoreactAllChannels.delete(target)
        : false;
      await message.delete().catch(() => null);
      const statusMsg = await message.channel
        .send(
          removedRule
            ? `Autoreact removed: messages containing \`${target}\` will no longer auto-react.`
            : removedChannel
              ? `Autoreact channel removed: <#${target}> will no longer auto-react all messages.`
              : `No autoreact rule found for \`${target}\`.`
        )
        .catch(() => null);
      if (statusMsg) {
        setTimeout(() => statusMsg.delete().catch(() => null), 7000);
      }
      return;
    }

    const trigger = addMatch[1].toLowerCase();
    const emojiInput = addMatch[2];
    const emoji = normalizeAutoreactEmoji(emojiInput);
    if (!emoji) {
      await message.delete().catch(() => null);
      const invalidMsg = await message.channel
        .send("Invalid emoji. Use a Unicode emoji or custom emoji like `<:name:id>` / `<a:name:id>`.")
        .catch(() => null);
      if (invalidMsg) {
        setTimeout(() => invalidMsg.delete().catch(() => null), 7000);
      }
      return;
    }

    client.autoreactRules.set(trigger, emoji);
    await message.delete().catch(() => null);
    const okMsg = await message.channel
      .send(`Autoreact added: messages containing \`${trigger}\` will react with ${emojiInput}.`)
      .catch(() => null);
    if (okMsg) {
      setTimeout(() => okMsg.delete().catch(() => null), 7000);
    }
    return;
  }

  if (message.channel.id === COUNTING_CHANNEL_ID && !message.author.bot) {
    if (!client.countingStateLoaded) {
      await loadCountingStateFromDatabase(client);
    }

    const number = parseCountingNumber(message.content);
    if (number !== null) {
      const state = getCountingState(client, message.channel.id);
      const usedTwiceInRow = state.lastUserId === message.author.id;
      const isExpectedNumber = number === state.nextNumber;

      if (!usedTwiceInRow && isExpectedNumber) {
        state.nextNumber += 1;
        state.lastUserId = message.author.id;
        await saveCountingStateToDatabase(client, message.channel.id);
        await message.react(COUNTING_SUCCESS_REACTION).catch(() => null);
        return;
      }

      const ruinedAt = Math.max(0, state.nextNumber - 1);
      state.nextNumber = 1;
      state.lastUserId = null;
      await saveCountingStateToDatabase(client, message.channel.id);
      const failEmbed = new EmbedBuilder()
        .setColor(0xffedfa)
        .setDescription(
          `𓏴    ࣪  ${message.author}     :   ${message.author.username}\n\n    ( <a:poutsy:1476492465438724137>  )  —— ruined the counting at __${ruinedAt}__\n\n    <:dns_clingfy_emoji:1476592669697507338> <:clingfy_dns:1476589815028777102>start over!  :: ꒰ new number is **1** ੭  ִ <a:dns_clingfy_emoji:1477541213384081490>`
        )
        .setFooter({ text: EMBED_COPY.shared.footers.default });
      await message.channel.send({ embeds: [failEmbed] });
      return;
    }
  }

  const isSelfMessage = message.author.id === client.user?.id;
  const isAutoreactChannel = client.autoreactAllChannels.has(message.channel.id);
  const shouldProcessAutoreact = isAutoreactChannel || !message.author.bot || isSelfMessage;
  if (shouldProcessAutoreact && !contentTrimmed.startsWith(".")) {
    const searchableAutoreactText = getMessageSearchableText(message);
    const matchedEmojis = isAutoreactChannel
      ? getAutoreactRuleEmojis(client.autoreactRules)
      : client.autoreactRules.size > 0
        ? getAutoreactMatches(searchableAutoreactText, client.autoreactRules)
        : [];
    for (const emoji of matchedEmojis) {
      await message.react(emoji).catch(() => null);
    }
  }

  if (contentLower === ".ticketpanel") {
    if (message.author.bot) return;
    if (!memberHasAnyAllowedRole(message.member, PANEL_ACCESS_ROLE_IDS)) {
      await message.delete().catch(() => null);
      await message.author
        .send("You do not have permission to use `.ticketpanel`. Required role is missing.")
        .catch(() => null);
      return;
    }

    await message.delete().catch(() => null);

    const guildIcon = message.guild.iconURL({ extension: "png", size: 256 });
    const panelEmbed = new EmbedBuilder()
      .setColor(0xffedfa)
      .setDescription(MAIN_TICKET_PANEL_TEXT)
      .setFooter({ text: EMBED_COPY.shared.footers.default });
    if (guildIcon) panelEmbed.setThumbnail(guildIcon);
    const orderRow = buildTicketTypeSelectRow();

    let sentPanel = null;
    try {
      sentPanel = await message.channel.send({
        embeds: [panelEmbed],
        components: [orderRow]
      });
    } catch (error) {
      console.error("[TicketPanel] Failed to send ticket panel:", error);
      await message.author
        .send("I couldn't send the ticket panel. Check the select-menu emoji/components in the config.")
        .catch(() => null);
      return;
    }

    client.registerInteractiveMessage(sentPanel);
    return;
  }

  if (contentLower === ".verifypanel") {
    if (message.author.bot) return;
    if (!memberHasAnyAllowedRole(message.member, PANEL_ACCESS_ROLE_IDS)) {
      await message.delete().catch(() => null);
      await message.author
        .send("You do not have permission to use `.verifypanel`. Required role is missing.")
        .catch(() => null);
      return;
    }

    await message.delete().catch(() => null);
    await verifyPanelModule.sendVerifyPanel(message.channel, message.guild.id, client);
    return;
  }

  if (contentLower === ".fastpass") {
    if (message.author.bot) return;

    const hasTicketControlRole = TICKET_CONTROL_ROLE_IDS.some((roleId) => message.member?.roles?.cache?.has(roleId));
    if (!hasTicketControlRole) {
      await message.delete().catch(() => null);
      await message.author
        .send(PLAIN_TEXT_COPY.commands.fastpass.staffOnly)
        .catch(() => null);
      return;
    }

    const ticketType = resolveCategoryTicketTypeForChannel(client, message.channel);
    const isManagedOrderTicket = [
      TICKET_TYPE_UGC,
      TICKET_TYPE_DISCORD_SERVICES
    ].includes(
      String(ticketType || "").trim().toLowerCase()
    );
    if (!isManagedOrderTicket || !isOpenCategoryTicketChannel(message.channel)) {
      await message.delete().catch(() => null);
      const invalidChannelMsg = await message.channel
        .send(PLAIN_TEXT_COPY.commands.fastpass.ticketOnly)
        .catch(() => null);
      if (invalidChannelMsg) {
        setTimeout(() => invalidChannelMsg.delete().catch(() => null), 7000);
      }
      return;
    }

    await message.delete().catch(() => null);
    await message.channel.send({ content: FASTPASS_OPTIONS_TEXT }).catch(() => null);
    return;
  }

  const ticketFormAutoresponders = PLAIN_TEXT_COPY.core.ticketFormAutoresponders || {};
  const ticketFormCommandMap = {
    "-comm": TICKET_TYPE_UGC,
    "-shop": TICKET_TYPE_DISCORD_SERVICES,
    "-support": TICKET_TYPE_SUPPORT
  };

  if (Object.prototype.hasOwnProperty.call(ticketFormCommandMap, contentLower)) {
    if (message.author.bot) return;

    const ticketType = resolveCategoryTicketTypeForChannel(client, message.channel);
    const expectedTicketType = ticketFormCommandMap[contentLower];
    const isMatchingTicketType = String(ticketType || "").trim().toLowerCase() === expectedTicketType;
    const autoresponderText = String(ticketFormAutoresponders?.[expectedTicketType] || "").trim();

    if (!isMatchingTicketType || !isOpenCategoryTicketChannel(message.channel)) {
      return;
    }

    await message.delete().catch(() => null);

    if (expectedTicketType === TICKET_TYPE_UGC) {
      const menuText = String(COMS_SERVICES_MENU_TEXT || "").trim();
      if (!menuText) return;

      const sentMenu = await message.channel
        .send({
          embeds: [buildDiscordServiceEmbed(menuText)],
          components: [buildComsServicesMenuRow(message.author.id)]
        })
        .catch(() => null);
      if (sentMenu && typeof client.registerInteractiveMessage === "function") {
        client.registerInteractiveMessage(sentMenu);
      }
      return;
    }

    if (expectedTicketType === TICKET_TYPE_SUPPORT) {
      const menuText = String(SUPPORT_SERVICES_MENU_TEXT || "").trim();
      if (!menuText) return;

      const sentMenu = await message.channel
        .send({
          embeds: [buildDiscordServiceEmbed(menuText)],
          components: [buildSupportServicesMenuRow(message.author.id)]
        })
        .catch(() => null);
      if (sentMenu && typeof client.registerInteractiveMessage === "function") {
        client.registerInteractiveMessage(sentMenu);
      }
      return;
    }

    if (expectedTicketType === TICKET_TYPE_DISCORD_SERVICES) {
      const menuText = String(DISCORD_SERVICES_MENU_TEXT || "").trim();
      if (!menuText) return;

      const sentMenu = await message.channel
        .send({
          embeds: [buildDiscordServiceEmbed(menuText)],
          components: [buildDiscordServicesMenuRow(message.author.id)]
        })
        .catch(() => null);
      if (sentMenu && typeof client.registerInteractiveMessage === "function") {
        client.registerInteractiveMessage(sentMenu);
      }
      return;
    }

    if (!autoresponderText) return;
    await sendCopyableOrderLayout(message.channel, autoresponderText);
    return;
  }

  const inCategoryTicketChannel = CATEGORY_TICKET_PARENT_IDS.has(String(message.channel.parentId || ""));
  const inThreadTicketChannel = isThreadTicketChannel(client, message.channel);
  if (!inCategoryTicketChannel && !inThreadTicketChannel) return;

  const ticketFlow = getTicketFlowState(client, message.channel);
  const ticketOwnerId = getTicketOwnerIdFromRuntimeState(client, message.channel, ticketFlow);

  if (ticketFlow.stage === "waiting_tos") {
    const searchable = getMessageSearchableText(message);
    if (!looksLikeTosAccepted(message.channel, searchable, ticketOwnerId)) {
      const isTicketOwnerMessage = !message.author.bot && (!ticketOwnerId || message.author.id === ticketOwnerId);
      if (isTicketOwnerMessage) {
        await message.delete().catch(() => null);
      }
      return;
    }

    const acceptedOwnerId = ticketOwnerId || ticketFlow.ownerId || null;
    await upsertTicketTosAcceptance({
      guildId: message.guild?.id,
      channelId: message.channel.id,
      ownerId: acceptedOwnerId,
      acceptedByUserId: acceptedOwnerId
    }).catch(() => false);

    const selectedTicketType = String(ticketFlow.selectedForm || "").trim().toLowerCase();
    const isManagedOrderFlow = ticketOrderWorkflowModule.supportsManagedTicketType(selectedTicketType);

    if (isManagedOrderFlow) {
      ticketFlow.stage = "order_collecting";
      ticketFlow.ownerId = acceptedOwnerId;
      client.ticketFlowByChannel.set(message.channel.id, ticketFlow);
      client.ticketTosAcceptedChannels.add(message.channel.id);
      client.tosProcessedChannels.add(message.channel.id);
      await ticketOrderWorkflowModule.startManagedTicketWorkflow(
        client,
        message.channel,
        selectedTicketType,
        acceptedOwnerId
      );
      return;
    }

    ticketFlow.stage = "completed";
    ticketFlow.ownerId = acceptedOwnerId;
    client.ticketFlowByChannel.set(message.channel.id, ticketFlow);
    client.ticketTosAcceptedChannels.add(message.channel.id);
    client.tosProcessedChannels.add(message.channel.id);
    await sendTicketAcceptedStartPrompt(message.channel, selectedTicketType, acceptedOwnerId).catch(() => null);
    return;
  }

  if (message.author.bot) return;
  const currentTicketType =
    String(ticketFlow.selectedForm || resolveCategoryTicketTypeForChannel(client, message.channel) || "")
      .trim()
      .toLowerCase() || null;

  const handledByTicketFormReview = await ticketOrderWorkflowModule.handleTicketFormSubmissionMessage(
    client,
    message,
    currentTicketType
  ).catch((error) => {
    console.error("[TicketFormReview] Failed to process the ticket submission:", error);
    return true;
  });
  if (handledByTicketFormReview) return;

  if (contentLower === ".revision") {
    const hasTicketControlRole = TICKET_CONTROL_ROLE_IDS.some((roleId) => message.member?.roles?.cache?.has(roleId));
    const canUseRevisionRequest = !ticketOwnerId || message.author.id === ticketOwnerId || hasTicketControlRole;
    if (!canUseRevisionRequest) return;

    await message.delete().catch(() => null);
    await message.channel.send({ content: REVISION_REQUEST_TEXT }).catch(() => null);
    return;
  }

  if (ticketOwnerId && message.author.id !== ticketOwnerId) return;

  const handledByManagedOrderWorkflow = await ticketOrderWorkflowModule.handleTicketOrderMessage(client, message, ticketFlow);
  if (handledByManagedOrderWorkflow) return;

  if (ticketFlow.stage === "waiting_intent") {
    const intent = detectTicketIntent(contentTrimmed);
    if (!intent) return;

    const formText = UGC_FORM_TEXT;
    if (!formText) return;

    await message.channel.send({ content: formText }).catch(() => null);
    await message.channel.send({ content: TICKET_FORM_FILL_PROMPT_TEXT }).catch(() => null);

    ticketFlow.stage = "waiting_form";
    ticketFlow.ownerId = ticketOwnerId || message.author.id;
    ticketFlow.selectedForm = intent;
    client.ticketFlowByChannel.set(message.channel.id, ticketFlow);
    return;
  }

  if (ticketFlow.stage === "waiting_form") {
    const searchable = getMessageSearchableText(message);
    if (!looksLikeSubmittedTicketForm(searchable)) return;

    const resolvedOwnerId = ticketOwnerId || message.author.id;
    const complianceRoleId = getTicketComplianceRoleId(client, message.channel);
    await sendTicketCompliancePing(message.channel, complianceRoleId);

    ticketFlow.stage = "completed";
    ticketFlow.ownerId = resolvedOwnerId;
    client.ticketFlowByChannel.set(message.channel.id, ticketFlow);
    return;
  }

  if (ticketFlow.stage === "completed") {
    const searchable = getMessageSearchableText(message);
    if (!TICKET_FASTPASS_REQUEST_REGEX.test(searchable)) return;

    const complianceRoleId = getTicketComplianceRoleId(client, message.channel);
    await sendTicketCompliancePing(message.channel, complianceRoleId, `## fastpass requested by <@${message.author.id}>`);
    return;
  }
});

client.on("messageReactionAdd", async (reaction, user) => {
  try {
    const handledByVerify = await verifyPanelModule.handleVerifyReaction(reaction, user);
    if (handledByVerify) return;

    await orderModule.handleOrderReaction(reaction, user);
  } catch (error) {
    console.warn("[ReactionHandler] Failed to process reaction:", error?.message || error);
  }
});

client.on("messageReactionRemove", async (reaction, user) => {
  try {
    await verifyPanelModule.handleVerifyReactionRemove(reaction, user);
  } catch (error) {
    console.warn("[VerifyReaction] Failed to process removed reaction:", error?.message || error);
  }
});

client.on("messageDelete", async (message) => {
  const channelId = message?.channelId || message?.channel?.id;
  const trackedLayout = getTrackedChannelLayout(channelId);
  if (!channelId || !trackedLayout) return;

  const trackedOverride = getTrackedChannelCounterOverride(client, channelId);
  if (trackedLayout.countMode === "vouch") {
    if (Number.isSafeInteger(trackedOverride) && trackedOverride >= 0 && shouldCountTrackedChannelMessage(message, trackedLayout)) {
      await setTrackedChannelCounterOverride(client, channelId, Math.max(0, trackedOverride - 1)).catch(() => null);
      await syncMessageCountChannelName(client, channelId).catch(() => null);
      return;
    }

    await syncMessageCountChannelName(client, channelId, { forceRecount: true }).catch(() => null);
    return;
  }

  const cachedCount = client.messageCountCache?.get(channelId);
  if (Number.isSafeInteger(cachedCount) && cachedCount >= 0) {
    client.messageCountCache.set(channelId, Math.max(0, cachedCount - 1));
  }

  await syncMessageCountChannelName(client, channelId).catch(() => null);
});

client.on("channelDelete", async (channel) => {
  const isCategoryTicket =
    channel?.type === ChannelType.GuildText && CATEGORY_TICKET_PARENT_IDS.has(String(channel?.parentId || ""));
  const isThreadTicket = channel?.isThread?.() && isRecognizedTicketChannelName(channel?.name);
  if (!isCategoryTicket && !isThreadTicket) return;

  await clearTicketRuntimeState(client, channel.id);
});

client.on("messageDeleteBulk", async (messages) => {
  if (!messages?.size) return;

  const firstMessage = messages.first();
  const channelId = firstMessage?.channelId || firstMessage?.channel?.id;
  const trackedLayout = getTrackedChannelLayout(channelId);
  if (!channelId || !trackedLayout) return;

  if (trackedLayout.countMode === "vouch") {
    const trackedOverride = getTrackedChannelCounterOverride(client, channelId);
    if (Number.isSafeInteger(trackedOverride) && trackedOverride >= 0) {
      let deletedCount = 0;
      for (const message of messages.values()) {
        if (shouldCountTrackedChannelMessage(message, trackedLayout)) {
          deletedCount += 1;
        }
      }

      if (deletedCount > 0) {
        await setTrackedChannelCounterOverride(client, channelId, Math.max(0, trackedOverride - deletedCount)).catch(() => null);
      }
      await syncMessageCountChannelName(client, channelId).catch(() => null);
      return;
    }

    await syncMessageCountChannelName(client, channelId, { forceRecount: true }).catch(() => null);
    return;
  }

  const cachedCount = client.messageCountCache?.get(channelId);
  if (Number.isSafeInteger(cachedCount) && cachedCount >= 0) {
    client.messageCountCache.set(channelId, Math.max(0, cachedCount - messages.size));
  }

  await syncMessageCountChannelName(client, channelId).catch(() => null);
});

client.on("interactionCreate", async (interaction) => {
  try {
    if (interaction.isAutocomplete()) {
      const hasAllowedRole = memberHasAnyAllowedRole(
        interaction.member,
        SLASH_COMMAND_ALLOWED_ROLE_IDS
      );
      const hasOrderExtraRole =
        interaction.commandName === "order" &&
        memberHasAnyAllowedRole(interaction.member, ORDER_COMMAND_EXTRA_ALLOWED_ROLE_IDS);
      const hasClaimExtraRole =
        interaction.commandName === "claim" &&
        memberHasAnyAllowedRole(interaction.member, CLAIM_COMMAND_EXTRA_ALLOWED_ROLE_IDS);
      const hasOrderingExtraRole =
        ORDERING_EXTRA_ROLE_COMMAND_NAMES.has(interaction.commandName) &&
        memberHasAnyAllowedRole(interaction.member, PAYMENT_COMMAND_EXTRA_ALLOWED_ROLE_IDS);
      const hasTicketStatusAccess =
        interaction.commandName === "ticketstatus" &&
        ticketStatusPanelModule.canUseTicketStatusCommand(interaction);
      const hasTicketControlExtraRole =
        TICKET_CONTROL_SLASH_COMMAND_NAMES.has(interaction.commandName) &&
        canUseTicketControls(interaction);
      const isPublicCommand = PUBLIC_SLASH_COMMAND_NAMES.has(interaction.commandName);
      const hasTicketAccessConfigAccess =
        interaction.commandName === "ticket" && ticketAccessModule.canManageTicketAccess(interaction);
      if (
        !hasAllowedRole &&
        !hasOrderExtraRole &&
        !hasClaimExtraRole &&
        !hasOrderingExtraRole &&
        !hasTicketStatusAccess &&
        !hasTicketControlExtraRole &&
        !isPublicCommand &&
        !hasTicketAccessConfigAccess
      ) {
        await interaction.respond([]).catch(() => null);
        return;
      }

      const command = client.commands.get(interaction.commandName);
      if (typeof command?.autocomplete === "function") {
        await command.autocomplete(interaction);
      } else {
        await interaction.respond([]).catch(() => null);
      }
      return;
    }

    if (interaction.isChatInputCommand()) {
      const hasAllowedRole = memberHasAnyAllowedRole(
        interaction.member,
        SLASH_COMMAND_ALLOWED_ROLE_IDS
      );
      const hasOrderExtraRole =
        interaction.commandName === "order" &&
        memberHasAnyAllowedRole(interaction.member, ORDER_COMMAND_EXTRA_ALLOWED_ROLE_IDS);
      const hasClaimExtraRole =
        interaction.commandName === "claim" &&
        memberHasAnyAllowedRole(interaction.member, CLAIM_COMMAND_EXTRA_ALLOWED_ROLE_IDS);
      const hasOrderingExtraRole =
        ORDERING_EXTRA_ROLE_COMMAND_NAMES.has(interaction.commandName) &&
        memberHasAnyAllowedRole(interaction.member, PAYMENT_COMMAND_EXTRA_ALLOWED_ROLE_IDS);
      const hasTicketStatusAccess =
        interaction.commandName === "ticketstatus" &&
        ticketStatusPanelModule.canUseTicketStatusCommand(interaction);
      const hasTicketControlExtraRole =
        TICKET_CONTROL_SLASH_COMMAND_NAMES.has(interaction.commandName) &&
        canUseTicketControls(interaction);
      const isPublicCommand = PUBLIC_SLASH_COMMAND_NAMES.has(interaction.commandName);
      const hasTicketAccessConfigAccess =
        interaction.commandName === "ticket" && ticketAccessModule.canManageTicketAccess(interaction);
      if (
        !hasAllowedRole &&
        !hasOrderExtraRole &&
        !hasClaimExtraRole &&
        !hasOrderingExtraRole &&
        !hasTicketStatusAccess &&
        !hasTicketControlExtraRole &&
        !isPublicCommand &&
        !hasTicketAccessConfigAccess
      ) {
        await interaction.reply({
          content: "You do not have permission to use slash commands.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const command = client.commands.get(interaction.commandName);
      if (!command) return;
      await command.execute(interaction);
      return;
    }

    if (interaction.isRoleSelectMenu() && interaction.customId === roleallModule.ROLEALL_CUSTOM_ID) {
      const hasAllowedRole = memberHasAnyAllowedRole(
        interaction.member,
        SLASH_COMMAND_ALLOWED_ROLE_IDS
      );
      if (!hasAllowedRole) {
        await interaction.reply({
          content: "You do not have permission to use this.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }
      await roleallModule.handleRoleSelect(interaction, client);
      return;
    }

    if (interaction.isButton()) {
      if (interaction.customId === MEMBER_DIARY_ROLE_BUTTON_ID) {
        if (!interaction.inGuild()) {
          await interaction.reply({ content: "This button only works in a server.", flags: MessageFlags.Ephemeral });
          return;
        }

        // Always fetch fresh member from guild to bypass any locked thread restrictions
        const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
        if (!member) {
          await interaction.reply({
            content: "Could not find your server profile. Please try again.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const role =
          interaction.guild.roles.cache.get(MEMBER_DIARY_ROLE_ID) ||
          (await interaction.guild.roles.fetch(MEMBER_DIARY_ROLE_ID).catch(() => null));
        if (!role) {
          await interaction.reply({
            content: "That role is not configured correctly right now.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        if (member.roles.cache.has(MEMBER_DIARY_ROLE_ID)) {
          await interaction.reply({
            content: `You already have ${role}.`,
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        // Use direct REST API call to bypass locked thread restrictions
        try {
          await interaction.guild.members.edit(member.id, {
            roles: [...member.roles.cache.keys(), MEMBER_DIARY_ROLE_ID]
          }, { reason: "Claimed via member diary rules button" });
        } catch (roleError) {
          console.error("[DiaryRole] Failed to grant role:", roleError?.message || roleError);
          await interaction.reply({
            content: "I couldn't give you the role — the bot may not have permission. Please contact staff.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        await interaction.reply({
          content: `Role granted: ${role}`,
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const handledByHelp = await helpModule.handleHelpButton(interaction);
      if (handledByHelp) {
        return;
      }

      const handledByStaffLeaderboard = await staffLeaderboardModule.handleStaffLeaderboardButton(interaction);
      if (handledByStaffLeaderboard) {
        return;
      }

      const handledByVerifyPanel = await verifyPanelModule.handleVerifyButton(interaction);
      if (handledByVerifyPanel) {
        return;
      }

      const handledByPoll = await pollModule.handlePollButton(interaction, client);
      if (handledByPoll) {
        return;
      }

      const handledBySticky = await stickyModule.handleStickyButton(interaction, client);
      if (handledBySticky) {
        return;
      }

      const handledByAutoResponder = await autoResponderModule.handleAutoResponderButton(interaction, client);
      if (handledByAutoResponder) {
        return;
      }

      const handledByCustomDrop = await customDropModule.handleCustomDropButton(interaction, client);
      if (handledByCustomDrop) {
        return;
      }

      const handledByOrder = await orderModule.handleOrderButton(interaction);
      if (handledByOrder) {
        return;
      }

      const handledByTicketOrderWorkflow = await ticketOrderWorkflowModule.handleWorkflowButton(interaction, client);
      if (handledByTicketOrderWorkflow) {
        return;
      }

      const handledByClaimEvent = await claimeventModule.handleClaimEventButton(interaction, client);
      if (handledByClaimEvent) {
        return;
      }

      if (interaction.customId === giveawayModule.GIVEAWAY_ENTER_BUTTON_ID) {
        await giveawayModule.handleEnterButton(interaction, client);
        return;
      }

      if (
        interaction.customId === roleallModule.ROLEALL_CONFIRM_ID ||
        interaction.customId === roleallModule.ROLEALL_CANCEL_ID
      ) {
        const hasAllowedRole = memberHasAnyAllowedRole(
          interaction.member,
          SLASH_COMMAND_ALLOWED_ROLE_IDS
        );
        if (!hasAllowedRole) {
          await interaction.reply({
            content: "You do not have permission to use this.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }
        if (interaction.customId === roleallModule.ROLEALL_CONFIRM_ID) {
          await roleallModule.handleConfirm(interaction, client);
        } else {
          await roleallModule.handleCancel(interaction, client);
        }
        return;
      }

      if (interaction.customId === threadTicketConfigModule.THREAD_TICKET_OPEN_BUTTON_ID) {
        const acknowledged = await safeInteractionDeferReply(interaction, { flags: MessageFlags.Ephemeral });
        if (!acknowledged) return;

        const openedTicket = await createPrivateThreadTicket(interaction, client);
        if (!openedTicket.ok) {
          await interaction.editReply({ content: openedTicket.message });
          return;
        }

        await interaction.editReply({ content: `Ticket created: ${openedTicket.thread}` });
        return;
      }

      if (interaction.customId === TICKET_TOS_ACCEPT_BUTTON_ID) {
        const inCategoryTicketChannel = CATEGORY_TICKET_PARENT_IDS.has(String(interaction.channel?.parentId || ""));
        const inThreadTicketChannel = isThreadTicketChannel(client, interaction.channel);
        if (!inCategoryTicketChannel && !inThreadTicketChannel) {
          await interaction.reply({
            content: "This button only works inside tickets.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const ticketFlow = getTicketFlowState(client, interaction.channel);
        const ticketOwnerId = getTicketOwnerIdFromRuntimeState(client, interaction.channel, ticketFlow);
        if (ticketOwnerId && interaction.user.id !== ticketOwnerId) {
          await interaction.reply({
            content: "Only the ticket owner can accept the terms.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        if (ticketFlow.stage !== "waiting_tos") {
          await interaction.reply({
            content: "Terms are already accepted for this ticket.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const acceptedReplySent = await safeInteractionReply(interaction, {
          content: buildTicketTosAcceptedText(ticketOwnerId || interaction.user.id),
          flags: MessageFlags.Ephemeral
        });
        if (!acceptedReplySent) return;

        await upsertTicketTosAcceptance({
          guildId: interaction.guildId,
          channelId: interaction.channelId,
          ownerId: ticketOwnerId || interaction.user.id,
          acceptedByUserId: interaction.user.id
        }).catch(() => false);

        await grantBuyerRoleForMember(
          interaction.guild,
          ticketOwnerId || interaction.user.id,
          "Granted via ticket TOS acceptance"
        ).catch(() => null);

        const selectedTicketType = String(ticketFlow.selectedForm || "").trim().toLowerCase();
        const isManagedOrderFlow = ticketOrderWorkflowModule.supportsManagedTicketType(selectedTicketType);

        if (isManagedOrderFlow) {
          ticketFlow.stage = "order_collecting";
          ticketFlow.ownerId = ticketOwnerId || interaction.user.id;
          client.ticketFlowByChannel.set(interaction.channel.id, ticketFlow);
          client.ticketTosAcceptedChannels.add(interaction.channel.id);
          client.tosProcessedChannels.add(interaction.channel.id);

          await ticketOrderWorkflowModule.startManagedTicketWorkflow(
            client,
            interaction.channel,
            selectedTicketType,
            ticketOwnerId || interaction.user.id
          );
          return;
        }

        ticketFlow.stage = "completed";
        ticketFlow.ownerId = ticketOwnerId || interaction.user.id;
        client.ticketFlowByChannel.set(interaction.channel.id, ticketFlow);
        client.ticketTosAcceptedChannels.add(interaction.channel.id);
        client.tosProcessedChannels.add(interaction.channel.id);

        await sendTicketAcceptedStartPrompt(
          interaction.channel,
          selectedTicketType,
          ticketOwnerId || interaction.user.id
        ).catch(() => null);
        return;
      }

      if (interaction.customId === "ticket:open") {
        const acknowledged = await safeInteractionDeferReply(interaction, { flags: MessageFlags.Ephemeral });
        if (!acknowledged) return;

        const openingRestriction = await getTicketOpeningRestriction(interaction, client, TICKET_TYPE_UGC);
        if (openingRestriction) {
          await interaction.editReply({ content: openingRestriction });
          return;
        }

        const existingTicket = interaction.guild.channels.cache.find(
          (ch) =>
            ch.type === ChannelType.GuildText &&
            ch.parentId === TICKET_CATEGORY_ID &&
            ch.topic?.includes(`owner:${interaction.user.id}`) &&
            !ch.name.startsWith("closed-")
        );

        if (existingTicket) {
          await interaction.editReply({
            content: `You already have an open ticket: ${existingTicket}`
          });
          return;
        }

        const existingTicketTargets = await collectOpenTicketTargetsForGuild(client, interaction.guild);
        const highestExistingTicketNumber = getHighestExistingTicketNumberForType(
          client,
          existingTicketTargets.values(),
          TICKET_TYPE_UGC
        );
        if (highestExistingTicketNumber > 0) {
          await setTicketCounterAtLeast(
            interaction.guildId,
            highestExistingTicketNumber,
            getTicketCounterScope(TICKET_TYPE_UGC)
          ).catch(() => null);
        }

        const counterResult = await getAndIncrementTicketCounter(
          interaction.guildId,
          getTicketCounterScope(TICKET_TYPE_UGC)
        );
        const ticketNumber = counterResult.ok ? counterResult.count : 1;
        const channelName = buildCategoryTicketChannelName({
          rawUsername: interaction.user?.username,
          ticketType: TICKET_TYPE_UGC,
          ticketNumber
        });
        const permissionOverwrites = [
          buildTicketHiddenOverwrite(interaction.guild.roles.everyone.id),
          buildTicketAccessOverwrite(interaction.user.id)
        ];

        const helperMember = await interaction.guild.members.fetch(TICKET_HELPER_USER_ID).catch(() => null);
        if (helperMember) {
          permissionOverwrites.push(buildTicketAccessOverwrite(helperMember.id));
        }

        for (const roleId of TICKET_ROLE_IDS) {
          const role =
            interaction.guild.roles.cache.get(roleId) ||
            (await interaction.guild.roles.fetch(roleId).catch(() => null));
          if (!role) continue;
          permissionOverwrites.push(buildTicketAccessOverwrite(role.id));
        }

        const ticketChannel = await interaction.guild.channels.create({
          name: channelName,
          type: ChannelType.GuildText,
          parent: TICKET_CATEGORY_ID,
          topic: `owner:${interaction.user.id}`,
          permissionOverwrites
        });

        const controlRow = buildTicketControlRow();

        const guildIcon = interaction.guild.iconURL({ extension: "png", size: 256 });
        const legacyControlMessageParts = [
          `<@${interaction.user.id}>`,
          ...TICKET_OPENING_STAFF_ROLE_IDS.map((roleId) => `<@&${roleId}>`)
        ];
        const sentControlMessage = await ticketChannel.send({
          content: legacyControlMessageParts.join(" "),
          embeds: [buildTicketTosEmbed(guildIcon)],
          components: [controlRow],
          allowedMentions: {
            parse: [],
            roles: TICKET_OPENING_STAFF_ROLE_IDS,
            users: [interaction.user.id]
          }
        });
        client.registerInteractiveMessage(sentControlMessage);

        const sentTosPrompt = await sendTicketTosPrompt(ticketChannel, guildIcon, "legacy ticket", {
          ownerId: interaction.user.id,
          pingOwner: true,
          pingStaff: true
        });
        if (sentTosPrompt && typeof client.registerInteractiveMessage === "function") {
          client.registerInteractiveMessage(sentTosPrompt);
        }

        client.ticketFlowByChannel.set(ticketChannel.id, {
          stage: "waiting_tos",
          ownerId: interaction.user.id,
          selectedForm: null
        });
        client.ticketTosAcceptedChannels.delete(ticketChannel.id);
        client.tosProcessedChannels.delete(ticketChannel.id);
        client.ticketMetaByChannel.set(ticketChannel.id, {
          openedByUserId: interaction.user.id,
          openedByTag: interaction.user.tag,
          openedAtMs: Date.now(),
          guildId: interaction.guild.id,
          channelId: ticketChannel.id,
          transcriptChannelId: TICKET_TRANSCRIPT_CHANNEL_ID,
          complianceRoleId: TICKET_COMPLIANCE_ROLE_ID,
          ticketKind: "channel"
        });

        const dmEmbed = new EmbedBuilder()
          .setColor(0xffedfa)
          .setDescription(buildTicketCreatedDmText(ticketChannel, new Date()))
          .setFooter({ text: EMBED_COPY.shared.footers.default });
        if (guildIcon) dmEmbed.setThumbnail(guildIcon);
        await interaction.user.send({ embeds: [dmEmbed] }).catch(() => null);

        await interaction.editReply({
          content: `Ticket created: ${ticketChannel}`
        });
        return;
      }

      if (interaction.customId === "ticket:claim") {
        const isCreatorInReviewedOrderTicket =
          Boolean(ticketOrderWorkflowModule.getCreatorByUserId(interaction.user.id)) &&
          String(interaction.channel?.parentId || "") === COMMS_TICKET_CATEGORY_ID;
        if (isCreatorInReviewedOrderTicket) {
          await interaction.reply({
            content: "Please press **accept** on the order review instead — that will claim this order ticket for you.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        if (!canUseTicketControls(interaction)) {
          await interaction.reply({
            content: "Only ticket staff can use this button.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        if (interaction.channelId) {
          const existingMeta = client.ticketMetaByChannel.get(interaction.channelId) || {};
          client.ticketMetaByChannel.set(interaction.channelId, {
            ...existingMeta,
            claimedByUserId: interaction.user.id,
            claimedByTag: interaction.user.tag,
            claimedAtMs: Date.now()
          });
        }

        await interaction.reply({
          content: `Ticket claimed by ${interaction.user}.`,
          ephemeral: false
        });
        await ticketStatusPanelModule.refreshTicketStatusPanel(interaction.client, interaction.guildId).catch(() => null);
        return;
      }

      if (interaction.customId === "ticket:close") {
        if (!canUseTicketControls(interaction)) {
          await interaction.reply({
            content: "Only ticket staff can use this button.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const channelToClose = interaction.channel;
        const closeReplySent = await safeInteractionReply(interaction, { content: "Closing ticket in 3 seconds..." });
        if (!closeReplySent) return;

        await createAndSendTicketTranscript(client, channelToClose, {
          closedByUserId: interaction.user.id,
          closedByTag: interaction.user.tag,
          closedAtMs: Date.now(),
          closeReason: null
        }).catch((error) => {
          console.warn("[TicketTranscript] Failed to create transcript:", error?.message || error);
        });

        if (interaction.channelId) {
          await clearTicketRuntimeState(client, interaction.channelId);
        }

        setTimeout(() => {
          interaction.channel.delete("Ticket closed").catch(() => null);
        }, 3000);
        return;
      }

      if (interaction.customId === "ticket:close_reason") {
        if (!canUseTicketControls(interaction)) {
          await interaction.reply({
            content: "Only ticket staff can use this button.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const modal = new ModalBuilder().setCustomId("ticket:close_reason_modal").setTitle("Close Ticket");
        const reasonInput = new TextInputBuilder()
          .setCustomId("reason")
          .setLabel("Reason for closing")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
          .setMaxLength(500);
        modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
        await interaction.showModal(modal);
        return;
      }

      if (!interaction.customId.startsWith("paymethod:")) return;

      const methodKey = interaction.customId.split(":")[1];
      const method = PAYMENT_METHOD_CONFIG[methodKey];
      if (!method) {
        await interaction.reply({
          content: "Unknown payment method button.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const paymentReplyAcknowledged = await safeInteractionDeferReply(interaction, { flags: MessageFlags.Ephemeral });
      if (!paymentReplyAcknowledged) return;

      await interaction.channel.send({ content: method.instructions }).catch(() => null);
      await interaction.channel
        .send({
          content: PAYMENT_ORDER_WAIT_TEXT,
          allowedMentions: TICKET_ALERT_ROLE_IDS.length ? { roles: TICKET_ALERT_ROLE_IDS } : { parse: [] }
        })
        .catch(() => null);

      await safeInteractionReply(interaction, {
        content: `${method.short} instructions posted below.`,
        flags: MessageFlags.Ephemeral
      });
    }

    if (interaction.isStringSelectMenu()) {
      const handledByCustomDrop = await customDropModule.handleCustomDropSelect(interaction, client);
      if (handledByCustomDrop) {
        return;
      }
    }

    if (
      interaction.isStringSelectMenu() &&
      interaction.customId.startsWith(SUPPORT_SERVICES_MENU_SELECT_PREFIX)
    ) {
      const requesterUserId = interaction.customId.slice(SUPPORT_SERVICES_MENU_SELECT_PREFIX.length);
      if (!requesterUserId || interaction.user.id !== requesterUserId) {
        await interaction.reply({
          content: "Only the person who used `-support` can use this menu.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const selectedService = String(interaction.values?.[0] || "").trim().toLowerCase();
      const selectedLayout = String(SUPPORT_SERVICE_LAYOUTS?.[selectedService] || "").trim();
      if (!isConfiguredOrderLayout(selectedLayout)) {
        await interaction.reply({
          content: "That support layout has not been configured yet.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const cooldown = beginOrderLayoutSelectCooldown(interaction);
      if (!cooldown.allowed) {
        await replyWithOrderLayoutCooldown(interaction, cooldown);
        return;
      }

      if (interaction.channelId && interaction.client?.ticketMetaByChannel instanceof Map) {
        const existingTicketMeta = interaction.client.ticketMetaByChannel.get(interaction.channelId) || {};
        interaction.client.ticketMetaByChannel.set(interaction.channelId, {
          ...existingTicketMeta,
          supportServiceVariant: selectedService
        });
      }

      const acknowledged = await interaction
        .update({ components: [buildSupportServicesMenuRow(requesterUserId)] })
        .then(() => true)
        .catch(() => false);
      if (!acknowledged) {
        clearOrderLayoutSelectCooldown(cooldown);
        return;
      }

      const sentLayout = await sendCopyableOrderLayout(interaction.channel, selectedLayout);
      if (!sentLayout.layoutMessage) {
        clearOrderLayoutSelectCooldown(cooldown);
        await interaction
          .followUp({
            content: "I couldn't send that support layout. Please try again.",
            flags: MessageFlags.Ephemeral
          })
          .catch(() => null);
      }
      return;
    }

    if (
      interaction.isStringSelectMenu() &&
      interaction.customId.startsWith(COMS_SERVICES_MENU_SELECT_PREFIX)
    ) {
      const requesterUserId = interaction.customId.slice(COMS_SERVICES_MENU_SELECT_PREFIX.length);
      if (!requesterUserId || interaction.user.id !== requesterUserId) {
        await interaction.reply({
          content: "Only the person who used `-comm` can use this menu.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const selectedService = String(interaction.values?.[0] || "").trim().toLowerCase();
      const selectedLayout = String(COMS_SERVICE_LAYOUTS?.[selectedService] || "").trim();
      if (!isConfiguredOrderLayout(selectedLayout)) {
        await interaction.reply({
          content: "That commissions layout has not been configured yet.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const cooldown = beginOrderLayoutSelectCooldown(interaction);
      if (!cooldown.allowed) {
        await replyWithOrderLayoutCooldown(interaction, cooldown);
        return;
      }

      if (interaction.channelId && interaction.client?.ticketMetaByChannel instanceof Map) {
        const existingTicketMeta = interaction.client.ticketMetaByChannel.get(interaction.channelId) || {};
        interaction.client.ticketMetaByChannel.set(interaction.channelId, {
          ...existingTicketMeta,
          comsServiceVariant: selectedService
        });
      }

      const acknowledged = await interaction
        .update({ components: [buildComsServicesMenuRow(requesterUserId)] })
        .then(() => true)
        .catch(() => false);
      if (!acknowledged) {
        clearOrderLayoutSelectCooldown(cooldown);
        return;
      }

      const sentLayout = await sendCopyableOrderLayout(interaction.channel, selectedLayout);
      if (!sentLayout.layoutMessage) {
        clearOrderLayoutSelectCooldown(cooldown);
        await interaction
          .followUp({
            content: "I couldn't send that commissions layout. Please try again.",
            flags: MessageFlags.Ephemeral
          })
          .catch(() => null);
      }
      return;
    }

    if (
      interaction.isStringSelectMenu() &&
      interaction.customId.startsWith(DISCORD_SERVICES_MENU_SELECT_PREFIX)
    ) {
      const requesterUserId = interaction.customId.slice(DISCORD_SERVICES_MENU_SELECT_PREFIX.length);
      if (!requesterUserId || interaction.user.id !== requesterUserId) {
        await interaction.reply({
          content: "Only the person who used `-purchase` can use this menu.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const selectedService = String(interaction.values?.[0] || "").trim().toLowerCase();
      const selectedLayout = String(DISCORD_SERVICE_LAYOUTS?.[selectedService] || "").trim();
      if (!isConfiguredOrderLayout(selectedLayout)) {
        await interaction.reply({
          content: "That Discord service layout has not been configured yet.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const cooldown = beginOrderLayoutSelectCooldown(interaction);
      if (!cooldown.allowed) {
        await replyWithOrderLayoutCooldown(interaction, cooldown);
        return;
      }

      if (interaction.channelId && interaction.client?.ticketMetaByChannel instanceof Map) {
        const existingTicketMeta = interaction.client.ticketMetaByChannel.get(interaction.channelId) || {};
        interaction.client.ticketMetaByChannel.set(interaction.channelId, {
          ...existingTicketMeta,
          discordServiceVariant: selectedService
        });
      }

      const acknowledged = await interaction
        .update({ components: [buildDiscordServicesMenuRow(requesterUserId)] })
        .then(() => true)
        .catch(() => false);
      if (!acknowledged) {
        clearOrderLayoutSelectCooldown(cooldown);
        return;
      }

      const sentLayout = await sendCopyableOrderLayout(interaction.channel, selectedLayout);
      if (!sentLayout.layoutMessage) {
        clearOrderLayoutSelectCooldown(cooldown);
        await interaction
          .followUp({
            content: "I couldn't send that service layout. Please try again.",
            flags: MessageFlags.Ephemeral
          })
          .catch(() => null);
      }
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === TICKET_PANEL_SELECT_ID) {
      const selectedType = String(interaction.values?.[0] || "").trim().toLowerCase();
      if (!CATEGORY_TICKET_TYPE_VALUES.includes(selectedType)) {
        await interaction.reply({
          content: "Unknown ticket type selected.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const acknowledged = await safeInteractionDeferReply(interaction, { flags: MessageFlags.Ephemeral });
      if (!acknowledged) return;

      const createdTicket = await createCategoryTicketFromSubmission(interaction, client, selectedType, null);
      if (!createdTicket.ok) {
        await interaction.editReply({ content: createdTicket.message });
        return;
      }

      await interaction.editReply({ content: `Ticket created: ${createdTicket.channel}` });
      return;
    }

    if (interaction.isStringSelectMenu()) {
      const handledByOrder = await orderModule.handleOrderButton(interaction);
      if (handledByOrder) {
        return;
      }

      const handledManagedPaymentSelect = await ticketOrderWorkflowModule.handlePaymentSelect(interaction, client);
      if (handledManagedPaymentSelect) {
        return;
      }
    }

    if (interaction.isModalSubmit()) {
      const handledBySticky = await stickyModule.handleStickyModal(interaction, client);
      if (handledBySticky) {
        return;
      }

      const handledByAutoResponder = await autoResponderModule.handleAutoResponderModal(interaction, client);
      if (handledByAutoResponder) {
        return;
      }

      const handledByCustomDrop = await customDropModule.handleCustomDropModal(interaction, client);
      if (handledByCustomDrop) {
        return;
      }
    }

    if (interaction.isModalSubmit() && interaction.customId === "ticket:close_reason_modal") {
      if (!canUseTicketControls(interaction)) {
        await interaction.reply({
          content: "Only ticket staff can submit this action.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const reason = interaction.fields.getTextInputValue("reason");
      const channelToClose = interaction.channel;
      await interaction.reply({
        content: `Ticket closed by ${interaction.user}.\nReason: ${reason}`
      });

      await createAndSendTicketTranscript(client, channelToClose, {
        closedByUserId: interaction.user.id,
        closedByTag: interaction.user.tag,
        closedAtMs: Date.now(),
        closeReason: reason
      }).catch((error) => {
        console.warn("[TicketTranscript] Failed to create transcript:", error?.message || error);
      });

      if (interaction.channelId) {
        await clearTicketRuntimeState(client, interaction.channelId);
      }

      setTimeout(() => {
        interaction.channel.delete("Ticket closed with reason").catch(() => null);
      }, 5000);
      return;
    }

    if (interaction.isModalSubmit()) {
      const handledByTicketOrderWorkflowModal = await ticketOrderWorkflowModule.handleWorkflowModal(interaction, client);
      if (handledByTicketOrderWorkflowModal) {
        return;
      }
    }

    if (interaction.isModalSubmit() && interaction.customId.startsWith(TICKET_MODAL_PREFIX)) {
      if (!interaction.inGuild()) {
        await interaction.reply({
          content: "This form only works in a server.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const ticketType = interaction.customId.slice(TICKET_MODAL_PREFIX.length);
      if (!CATEGORY_TICKET_TYPE_VALUES.includes(ticketType)) {
        await interaction.reply({
          content: "Unknown ticket form submitted.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const formPayload = buildTicketFormPayloadFromModal(ticketType, interaction);
      if (!formPayload) {
        await interaction.reply({
          content: "I couldn't read your form answers.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const acknowledged = await safeInteractionDeferReply(interaction, { flags: MessageFlags.Ephemeral });
      if (!acknowledged) return;

      const createdTicket = await createCategoryTicketFromSubmission(
        interaction,
        client,
        ticketType,
        formPayload
      );
      if (!createdTicket.ok) {
        await interaction.editReply({ content: createdTicket.message });
        return;
      }

      await interaction.editReply({ content: `Ticket created: ${createdTicket.channel}` });
      return;
    }
  } catch (error) {
    if (isBenignInteractionResponseError(error)) {
      return;
    }

    console.error("Interaction error:", error);

    if (interaction.isRepliable()) {
      const replyPayload = {
        content: "Something went wrong while handling that interaction.",
        flags: MessageFlags.Ephemeral
      };

      try {
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp(replyPayload);
        } else {
          await interaction.reply(replyPayload);
        }
      } catch (replyError) {
        if (isBenignInteractionResponseError(replyError)) return;

        console.error("Failed to send interaction error reply:", replyError?.message || replyError);
      }
    }
  }
});

client.login(token);