const { EmbedBuilder, ChannelType } = require("discord.js");
const { PLAIN_TEXT_COPY } = require("../constants/editableContent");
const {
  getTicketStatusPanelState,
  loadTicketQueueEntriesByGuild,
  upsertTicketStatusPanelState
} = require("../services/stateStore");
const { isRecognizedTicketChannelName } = require("./ticketNaming");
const { getConfiguredCreatorIdentities } = require("../config/creators");
const { SERVER_CONFIG } = require("../config/server");

const THEME_COLOR = 0xffedfa;
const DEFAULT_STATUS_CHANNEL_ID = SERVER_CONFIG.channels.ticketStatus;
const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;
const CATEGORY_TICKET_PARENT_IDS = new Set([
  SERVER_CONFIG.channels.commsTicketCategory,
  SERVER_CONFIG.channels.helpTicketCategory
].filter(Boolean));
const CLAIM_MESSAGE_REGEX = /^Ticket claimed by <@!?(\d{17,20})>\.?$/i;
const STATUS_OPTIONS = [
  "Accepting Orders",
  "Working on Orders",
  "Upload Day",
  "Replying to Tickets",
  "Offline",
  "Orders Closed"
];
const TICKET_TYPE_STATUS_LABELS = Object.freeze({
  ugc_services: "ugc services",
  discord_services: "purchases",
  goodies_support: "goodies & support"
});

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeLookup(value) {
  return normalizeText(value).toLowerCase();
}

function toDisplayName(value) {
  const text = normalizeText(value);
  if (!text) return "Creator";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function getConfiguredTicketStatusCreators() {
  return getConfiguredCreatorIdentities().map((creator) => ({
    key: creator.key,
    userId: creator.userId,
    label: toDisplayName(creator.label)
  }));
}

function getTicketStatusCreatorByKey(key) {
  const target = normalizeLookup(key);
  return getConfiguredTicketStatusCreators().find((entry) => normalizeLookup(entry.key) === target) || null;
}

function getTicketStatusCreatorByUserId(userId) {
  const target = normalizeText(userId);
  return getConfiguredTicketStatusCreators().find((entry) => entry.userId === target) || null;
}

function isValidStatusOption(value) {
  return STATUS_OPTIONS.includes(normalizeText(value));
}

function buildDefaultCreatorStatuses() {
  const output = {};
  for (const creator of getConfiguredTicketStatusCreators()) {
    output[creator.key] = {
      status: "Accepting Orders"
    };
  }
  return output;
}

function buildDefaultTicketTypeStates() {
  const output = {};
  for (const ticketType of Object.keys(TICKET_TYPE_STATUS_LABELS)) {
    output[ticketType] = true;
  }
  return output;
}

function normalizeTicketTypeStates(rawStates) {
  const defaults = buildDefaultTicketTypeStates();
  const next = {};

  for (const ticketType of Object.keys(defaults)) {
    next[ticketType] = rawStates?.[ticketType] !== false;
  }

  return next;
}

function buildDefaultPanelState(guildId) {
  return {
    guildId: normalizeText(guildId),
    channelId: DEFAULT_STATUS_CHANNEL_ID,
    scheduleMessageId: null,
    statusMessageId: null,
    ticketsOpen: true,
    creatorStatuses: buildDefaultCreatorStatuses(),
    ticketTypeStates: buildDefaultTicketTypeStates(),
    updatedAtMs: Date.now()
  };
}

function normalizeCreatorStatuses(rawStatuses) {
  const defaults = buildDefaultCreatorStatuses();
  const next = {};

  for (const creator of getConfiguredTicketStatusCreators()) {
    const rawStatus = normalizeText(rawStatuses?.[creator.key]?.status);
    next[creator.key] = {
      status: isValidStatusOption(rawStatus) ? rawStatus : defaults[creator.key].status
    };
  }

  return next;
}

async function getEffectiveTicketStatusPanelState(guildId) {
  const defaultState = buildDefaultPanelState(guildId);
  const stored = await getTicketStatusPanelState(guildId).catch(() => null);
  if (!stored) return defaultState;

  return {
    guildId: defaultState.guildId,
    channelId: normalizeText(stored.channelId) || defaultState.channelId,
    scheduleMessageId: normalizeText(stored.scheduleMessageId) || null,
    statusMessageId: normalizeText(stored.statusMessageId) || null,
    ticketsOpen: stored.ticketsOpen !== false,
    creatorStatuses: normalizeCreatorStatuses(stored.creatorStatuses),
    ticketTypeStates: normalizeTicketTypeStates(stored.ticketTypeStates),
    updatedAtMs: Number(stored.updatedAtMs) > 0 ? Number(stored.updatedAtMs) : Date.now()
  };
}

async function saveTicketStatusPanelState(nextState) {
  const current = await getEffectiveTicketStatusPanelState(nextState?.guildId);
  const merged = {
    ...current,
    ...nextState,
    guildId: current.guildId,
    creatorStatuses: normalizeCreatorStatuses(nextState?.creatorStatuses || current.creatorStatuses),
    ticketTypeStates: normalizeTicketTypeStates(nextState?.ticketTypeStates || current.ticketTypeStates),
    updatedAtMs: Date.now()
  };

  return upsertTicketStatusPanelState(merged);
}

function interactionMemberHasRole(member, roleId) {
  const memberRoles = member?.roles;
  if (!memberRoles || !roleId) return false;
  if (Array.isArray(memberRoles)) return memberRoles.includes(roleId);
  if (memberRoles.cache?.has) return memberRoles.cache.has(roleId);
  return false;
}

function canManageAllTicketStatuses(interaction) {
  return require("./adminRole").memberHasAdminRole(interaction?.member);
}

function canEditOwnTicketStatus(interaction) {
  return Boolean(getTicketStatusCreatorByUserId(interaction?.user?.id));
}

function canUseTicketStatusCommand(interaction) {
  return canManageAllTicketStatuses(interaction) || canEditOwnTicketStatus(interaction);
}

function getConfiguredTicketStatusTypes() {
  return Object.entries(TICKET_TYPE_STATUS_LABELS).map(([value, label]) => ({ value, label }));
}

function getTicketTypeStatusLabel(ticketType) {
  const normalized = normalizeLookup(ticketType);
  return TICKET_TYPE_STATUS_LABELS[normalized] || normalizeText(ticketType) || "ticket";
}

function isTicketTypeOpenInState(panelState, ticketType) {
  if (panelState?.ticketsOpen === false) return false;

  const normalized = normalizeLookup(ticketType);
  if (!normalized) return true;

  const explicitState = panelState?.ticketTypeStates?.[normalized];
  if (typeof explicitState === "boolean") {
    return explicitState;
  }

  return true;
}

function buildWorkScheduleEmbed() {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(PLAIN_TEXT_COPY.commands.ticketStatus.schedulePanel);
}

function buildWorkStatusEmbedText(rows) {
  return PLAIN_TEXT_COPY.commands.ticketStatus.statusPanel(rows);
}

async function resolveClaimedByUserId(client, channel) {
  const ticketMeta = client?.ticketMetaByChannel?.get?.(channel?.id) || null;
  const claimedByUserId = normalizeText(ticketMeta?.claimedByUserId);
  if (claimedByUserId) return claimedByUserId;

  if (!channel?.messages?.fetch) return null;
  const messages = await channel.messages.fetch({ limit: 40 }).catch(() => null);
  if (!messages?.size) return null;

  const ordered = [...messages.values()].sort(
    (left, right) => Number(right?.createdTimestamp || 0) - Number(left?.createdTimestamp || 0)
  );
  for (const message of ordered) {
    const match = normalizeText(message.content).match(CLAIM_MESSAGE_REGEX);
    if (match?.[1]) return match[1];
  }

  return null;
}

function isOpenTicketChannel(channel) {
  if (!channel || channel.type !== ChannelType.GuildText) return false;
  if (!CATEGORY_TICKET_PARENT_IDS.has(normalizeText(channel.parentId))) return false;
  if (String(channel.name || "").startsWith("closed-")) return false;
  if (!isRecognizedTicketChannelName(channel.name) && !/owner:\d{17,20}/.test(normalizeText(channel.topic))) {
    return false;
  }
  return true;
}

function normalizeQueueStatus(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "completed" || raw === "done" || raw === "finished") return "completed";
  if (raw === "in_progress" || raw === "in-progress" || raw === "in progress" || raw === "started") {
    return "in_progress";
  }
  return "waiting";
}

async function countClaimedOpenTicketsForCreator(client, guild, creatorUserId) {
  const targetUserId = normalizeText(creatorUserId);
  if (!guild?.channels?.cache || !targetUserId) return 0;

  const activeQueueEntries = await loadTicketQueueEntriesByGuild(guild.id).catch(() => []);
  if (Array.isArray(activeQueueEntries) && activeQueueEntries.length) {
    let queueCount = 0;

    for (const entry of activeQueueEntries) {
      if (normalizeQueueStatus(entry?.orderStatus) === "completed") continue;

      let managerUserId = normalizeText(entry?.managerUserId);
      if (!managerUserId && entry?.channelId) {
        const channel = guild.channels.cache.get(entry.channelId) || null;
        if (channel) {
          managerUserId = await resolveClaimedByUserId(client, channel);
        }
      }

      if (managerUserId === targetUserId) {
        queueCount += 1;
      }
    }

    return queueCount;
  }

  let fallbackCount = 0;
  for (const channel of guild.channels.cache.values()) {
    if (!isOpenTicketChannel(channel)) continue;
    const claimedByUserId = await resolveClaimedByUserId(client, channel);
    if (claimedByUserId === targetUserId) {
      fallbackCount += 1;
    }
  }

  return fallbackCount;
}

async function buildWorkStatusEmbed(client, guild, panelState) {
  const creators = getConfiguredTicketStatusCreators();
  const creatorRows = [];

  for (const creator of creators) {
    const claimedCount = await countClaimedOpenTicketsForCreator(client, guild, creator.userId);
    const storedStatus = normalizeText(panelState?.creatorStatuses?.[creator.key]?.status) || "Accepting Orders";
    creatorRows.push({
      label: creator.label,
      status: panelState?.ticketsOpen === false ? "Orders Closed" : storedStatus,
      claimedCount
    });
  }

  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(buildWorkStatusEmbedText(creatorRows));
}

async function fetchStatusTargetChannel(client, guild, channelId) {
  const targetId = normalizeText(channelId);
  if (!targetId) return null;

  return (
    guild?.channels?.cache?.get?.(targetId) ||
    (await client.channels.fetch(targetId).catch(() => null)) ||
    (await guild?.channels?.fetch?.(targetId).catch(() => null)) ||
    null
  );
}

async function syncTicketStatusPanel(client, guild, options = {}) {
  const currentState = await getEffectiveTicketStatusPanelState(guild.id);
  const targetChannelId = normalizeText(options.channelId) || currentState.channelId || DEFAULT_STATUS_CHANNEL_ID;
  const targetChannel = await fetchStatusTargetChannel(client, guild, targetChannelId);

  if (!targetChannel?.isTextBased?.()) {
    return {
      ok: false,
      reason: "invalid_channel"
    };
  }

  let scheduleMessage =
    currentState.scheduleMessageId && targetChannel.messages?.fetch
      ? await targetChannel.messages.fetch(currentState.scheduleMessageId).catch(() => null)
      : null;
  let statusMessage =
    currentState.statusMessageId && targetChannel.messages?.fetch
      ? await targetChannel.messages.fetch(currentState.statusMessageId).catch(() => null)
      : null;

  const scheduleEmbed = buildWorkScheduleEmbed();
  const statusEmbed = await buildWorkStatusEmbed(client, guild, currentState);

  if (scheduleMessage?.editable) {
    await scheduleMessage.edit({ embeds: [scheduleEmbed] }).catch(() => null);
  } else {
    scheduleMessage = await targetChannel.send({ embeds: [scheduleEmbed] }).catch(() => null);
  }

  if (statusMessage?.editable) {
    await statusMessage.edit({ embeds: [statusEmbed] }).catch(() => null);
  } else {
    statusMessage = await targetChannel.send({ embeds: [statusEmbed] }).catch(() => null);
  }

  const savedState = await saveTicketStatusPanelState({
    guildId: guild.id,
    channelId: targetChannel.id,
    scheduleMessageId: scheduleMessage?.id || null,
    statusMessageId: statusMessage?.id || null,
    ticketsOpen: currentState.ticketsOpen,
    creatorStatuses: currentState.creatorStatuses
  });

  return {
    ok: true,
    channel: targetChannel,
    state: savedState || currentState,
    scheduleMessage,
    statusMessage
  };
}

async function refreshTicketStatusPanel(client, guildId, options = {}) {
  const guild =
    client?.guilds?.cache?.get?.(guildId) ||
    (await client?.guilds?.fetch?.(guildId).catch(() => null));
  if (!guild) return { ok: false, reason: "missing_guild" };
  return syncTicketStatusPanel(client, guild, options);
}

module.exports = {
  DEFAULT_STATUS_CHANNEL_ID,
  STATUS_OPTIONS,
  canEditOwnTicketStatus,
  canManageAllTicketStatuses,
  canUseTicketStatusCommand,
  countClaimedOpenTicketsForCreator,
  getConfiguredTicketStatusCreators,
  getConfiguredTicketStatusTypes,
  getEffectiveTicketStatusPanelState,
  getTicketTypeStatusLabel,
  getTicketStatusCreatorByKey,
  getTicketStatusCreatorByUserId,
  isTicketTypeOpenInState,
  isValidStatusOption,
  refreshTicketStatusPanel,
  saveTicketStatusPanelState,
  syncTicketStatusPanel
};
