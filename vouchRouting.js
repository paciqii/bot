const { isRecognizedTicketChannelName } = require("./ticketNaming");
const { getConfiguredCreatorIdentities } = require("../config/creators");

const TICKET_OWNER_TOPIC_REGEX = /owner:(\d{17,20})/i;
const TICKET_CLAIM_TOPIC_REGEX = /claimed:(\d{17,20})/i;
const CLAIM_MESSAGE_REGEX = /^Ticket claimed by <@!?(\d{17,20})>\.?$/i;

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

function getConfiguredVouchCreators() {
  return getConfiguredCreatorIdentities().map((creator) => {
    const configuredPadLength = Number.parseInt(
      process.env[`${creator.envPrefix}_VOUCH_COUNTER_PAD_LENGTH`] ||
        process.env.SHARED_VOUCH_COUNTER_PAD_LENGTH ||
        4,
      10
    );

    return {
      key: creator.key,
      value: creator.key,
      label: creator.label,
      channelId: String(
        process.env[`${creator.envPrefix}_VOUCH_CHANNEL_ID`] ||
          process.env.SHARED_VOUCH_CHANNEL_ID ||
          ""
      ).trim(),
      userIds: [creator.userId],
      aliases: [...new Set([...creator.aliases, normalizeText(creator.label), creator.key])],
      channelNamePrefix: String(
        process.env[`${creator.envPrefix}_VOUCH_CHANNEL_PREFIX`] ||
          process.env.SHARED_VOUCH_CHANNEL_PREFIX ||
          ""
      ).trim(),
      counterPadLength:
        Number.isSafeInteger(configuredPadLength) && configuredPadLength > 0
          ? configuredPadLength
          : 4
    };
  });
}

function getConfiguredVouchCreatorByValue(value) {
  const normalizedValue = normalizeText(value);
  if (!normalizedValue) return null;

  return (
    getConfiguredVouchCreators().find(
      (entry) => entry.value === normalizedValue || entry.aliases.includes(normalizedValue)
    ) || null
  );
}

function getConfiguredVouchCreatorByChannelId(channelId) {
  const normalizedChannelId = String(channelId || "").trim();
  if (!normalizedChannelId) return null;

  return getConfiguredVouchCreators().find((entry) => entry.channelId === normalizedChannelId) || null;
}

function getConfiguredVouchCreatorByUserId(userId) {
  const normalizedUserId = String(userId || "").trim();
  if (!normalizedUserId) return null;

  return getConfiguredVouchCreators().find((entry) => entry.userIds.includes(normalizedUserId)) || null;
}

function getConfiguredVouchCreatorByText(value) {
  const normalizedValue = normalizeText(value);
  if (!normalizedValue) return null;

  return (
    getConfiguredVouchCreators().find(
      (entry) =>
        entry.aliases.includes(normalizedValue) ||
        entry.aliases.some((alias) => normalizedValue.includes(alias) || alias.includes(normalizedValue))
    ) || null
  );
}

async function resolveConfiguredVouchCreatorFromMember(guild, userId) {
  const normalizedUserId = String(userId || "").trim();
  if (!guild || !normalizedUserId) return null;

  const directMatch = getConfiguredVouchCreatorByUserId(normalizedUserId);
  if (directMatch) return directMatch;

  const member =
    guild.members?.cache?.get?.(normalizedUserId) ||
    (await guild.members?.fetch?.(normalizedUserId).catch(() => null));
  if (!member) return null;

  const nameCandidates = [
    member.displayName,
    member.nickname,
    member.user?.globalName,
    member.user?.username,
    member.user?.tag
  ];

  for (const candidate of nameCandidates) {
    const matchedCreator = getConfiguredVouchCreatorByText(candidate);
    if (matchedCreator) return matchedCreator;
  }

  return null;
}

function isTicketLikeChannel(client, channel) {
  if (!channel) return false;

  const ticketMeta = client?.ticketMetaByChannel?.get?.(channel.id) || null;
  const looksLikeTicketName = isRecognizedTicketChannelName(channel?.name);
  const hasOwnerTopic = TICKET_OWNER_TOPIC_REGEX.test(String(channel.topic || ""));

  if (channel.isThread?.()) {
    return Boolean(ticketMeta?.ticketKind === "thread") || looksLikeTicketName;
  }

  return Boolean(ticketMeta) || looksLikeTicketName || hasOwnerTopic;
}

function getTicketOwnerId(client, channel) {
  const ticketFlow = client?.ticketFlowByChannel?.get?.(channel?.id) || null;
  if (ticketFlow?.ownerId) return String(ticketFlow.ownerId).trim();

  const ticketMeta = client?.ticketMetaByChannel?.get?.(channel?.id) || null;
  if (ticketMeta?.openedByUserId) return String(ticketMeta.openedByUserId).trim();

  const topicMatch = String(channel?.topic || "").match(TICKET_OWNER_TOPIC_REGEX);
  if (topicMatch?.[1]) return topicMatch[1];

  const threadOwnerId = String(channel?.ownerId || "").trim();
  if (/^\d{17,20}$/.test(threadOwnerId)) return threadOwnerId;

  return null;
}

async function getLatestClaimInfo(client, channel) {
  const ticketMeta = client?.ticketMetaByChannel?.get?.(channel?.id) || null;
  if (ticketMeta?.claimedByUserId || ticketMeta?.claimedByTag) {
    return {
      userId: String(ticketMeta?.claimedByUserId || "").trim() || null,
      tag: String(ticketMeta?.claimedByTag || "").trim() || null
    };
  }

  const topicClaimMatch = String(channel?.topic || "").match(TICKET_CLAIM_TOPIC_REGEX);
  if (topicClaimMatch?.[1]) {
    return {
      userId: topicClaimMatch[1],
      tag: null
    };
  }

  if (!channel?.messages?.fetch) return null;

  const messages = await channel.messages.fetch({ limit: 100 }).catch(() => null);
  if (!messages?.size) return null;

  const sortedMessages = [...messages.values()].sort(
    (left, right) => Number(right?.createdTimestamp || 0) - Number(left?.createdTimestamp || 0)
  );

  for (const message of sortedMessages) {
    const match = String(message.content || "").trim().match(CLAIM_MESSAGE_REGEX);
    if (!match?.[1]) continue;

    return {
      userId: match[1],
      tag: null
    };
  }

  return null;
}

async function resolveClaimedVouchCreator(client, guild, channel) {
  const claimInfo = await getLatestClaimInfo(client, channel);
  if (!claimInfo) return null;

  const byUserId = getConfiguredVouchCreatorByUserId(claimInfo.userId);
  if (byUserId) return byUserId;

  const byMember = await resolveConfiguredVouchCreatorFromMember(guild, claimInfo.userId);
  if (byMember) return byMember;

  if (claimInfo.tag) {
    return getConfiguredVouchCreatorByText(claimInfo.tag);
  }

  return null;
}

function buildVouchCounterChannelName(layout, count) {
  const safeCount = Number.isSafeInteger(count) && count >= 0 ? count : 0;
  const safePadLength =
    Number.isSafeInteger(layout?.counterPadLength) && layout.counterPadLength > 0 ? layout.counterPadLength : 4;
  return `${String(layout?.channelNamePrefix || "").trim()}${String(safeCount).padStart(safePadLength, "0")}`;
}

function isCountedVouchMessage(message) {
  const description = String(message?.embeds?.[0]?.description || "");
  return (
    (
      /(?:✦|<:001_hrt:1514301774885031978>)\s*item purchased:/i.test(description) &&
      /(?:✦|<:001_hrt:1514301774885031978>)\s*rating(?:\s*\/\s*10)?:/i.test(description) &&
      /(?:✦|<:001_hrt:1514301774885031978>)\s*experience:/i.test(description)
    ) ||
    (
      /\*\*creator\*\*\s*:/i.test(description) &&
      /\*\*buyer\*\*\s*:/i.test(description) &&
      /\*\*order\*\*\s*:/i.test(description) &&
      /\*\*rate\*\*\s*:/i.test(description) &&
      /\*\*feedback\*\*\s*:/i.test(description)
    )
  );
}

module.exports = {
  buildVouchCounterChannelName,
  getConfiguredVouchCreatorByChannelId,
  getConfiguredVouchCreatorByText,
  getConfiguredVouchCreatorByValue,
  getConfiguredVouchCreators,
  getTicketOwnerId,
  isCountedVouchMessage,
  isTicketLikeChannel,
  resolveClaimedVouchCreator
};
