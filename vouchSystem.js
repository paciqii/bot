const path = require("node:path");
const {
  AttachmentBuilder,
  EmbedBuilder
} = require("discord.js");
const {
  EMBED_COPY,
  PLAIN_TEXT_COPY
} = require("../constants/editableContent");
const {
  getConfiguredVouchCreators
} = require("./vouchRouting");
const { getConfiguredCreatorIdentities } = require("../config/creators");
const { SERVER_CONFIG } = require("../config/server");
const { hasMeaningfulText } = require("./contentValidation");
const {
  getTicketQueueSnapshotByOwner,
  loadTicketQueueEntry,
  getVouchCounterDocument,
  loadVouchCounterDocumentsByGuild,
  setVouchCounterTotal,
  incrementVouchCounterTotal
} = require("../services/stateStore");

const DEFAULT_SHARED_VOUCH_CHANNEL_PREFIX = "╰୧．𝑏𝑎𝑘𝑖𝑛𝑔﹒";
const DEFAULT_VERIFIED_CREATOR_VOUCH_CHANNEL_PREFIX = "꒰♡．seller﹒proofs﹒";
const DEFAULT_VOUCH_IMPORT_DELAY_MS = 0;
const MIN_VOUCH_IMPORT_DELAY_MS = 0;
const MAX_VOUCH_IMPORT_DELAY_MS = 5000;
const THEME_COLOR = 0xffedfa;

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeTextLower(value) {
  return normalizeText(value).toLowerCase();
}

function clampNumber(value, minimum, maximum) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isSafeInteger(parsed)) return minimum;
  return Math.min(maximum, Math.max(minimum, parsed));
}

function getSharedVouchChannelId() {
  return (
    normalizeText(process.env.SHARED_VOUCH_CHANNEL_ID) ||
    normalizeText(process.env.REVIEW_CHANNEL_ID) ||
    normalizeText(process.env.VOUCH_CHANNEL_ID)
  );
}

function getSharedVouchChannelPrefix() {
  return normalizeText(process.env.SHARED_VOUCH_CHANNEL_PREFIX) || DEFAULT_SHARED_VOUCH_CHANNEL_PREFIX;
}

function getSharedVouchChannelSuffix() {
  return normalizeText(process.env.SHARED_VOUCH_CHANNEL_SUFFIX);
}

function getVerifiedCreatorVouchChannelId() {
  return normalizeText(process.env.VERIFIED_CREATOR_VOUCH_CHANNEL_ID);
}

function getVerifiedCreatorVouchChannelPrefix() {
  return (
    normalizeText(process.env.VERIFIED_CREATOR_VOUCH_CHANNEL_PREFIX) ||
    DEFAULT_VERIFIED_CREATOR_VOUCH_CHANNEL_PREFIX
  );
}

function resolveOverallVouchChannelId(targetCreatorOrChannel = null) {
  if (/^\d{17,20}$/.test(normalizeText(targetCreatorOrChannel))) {
    return normalizeText(targetCreatorOrChannel);
  }

  if (targetCreatorOrChannel?.overallChannelId) {
    return normalizeText(targetCreatorOrChannel.overallChannelId) || getSharedVouchChannelId();
  }

  if (targetCreatorOrChannel?.sharedChannelId) {
    return normalizeText(targetCreatorOrChannel.sharedChannelId) || getSharedVouchChannelId();
  }

  if (targetCreatorOrChannel?.value) {
    const matchedCreator = getSharedVouchCreatorByValue(targetCreatorOrChannel.value);
    if (matchedCreator?.overallChannelId) {
      return normalizeText(matchedCreator.overallChannelId) || getSharedVouchChannelId();
    }
  }

  return getSharedVouchChannelId();
}

function getOverallVouchChannelPrefix(channelId) {
  const targetChannelId = normalizeText(channelId);
  const configuredCreator = getConfiguredVouchCreators().find(
    (creator) => normalizeText(creator.channelId) === targetChannelId
  );
  if (normalizeText(configuredCreator?.channelNamePrefix)) {
    return normalizeText(configuredCreator.channelNamePrefix);
  }

  if (!targetChannelId || targetChannelId === getSharedVouchChannelId()) {
    return getSharedVouchChannelPrefix();
  }

  return getVerifiedCreatorVouchChannelPrefix();
}

function getOverallVouchCounterPadLength(channelId) {
  const targetChannelId = normalizeText(channelId);
  const configuredCreator = getConfiguredVouchCreators().find(
    (creator) => normalizeText(creator.channelId) === targetChannelId
  );
  if (Number.isSafeInteger(configuredCreator?.counterPadLength)) {
    return configuredCreator.counterPadLength;
  }

  if (!targetChannelId || targetChannelId === getSharedVouchChannelId()) {
    return clampNumber(process.env.SHARED_VOUCH_COUNTER_PAD_LENGTH || 3, 1, 8);
  }

  return 4;
}

function buildSharedVouchChannelName(totalVouches, targetCreatorOrChannel = null, channel = null) {
  const safeTotal = Math.max(0, Number.parseInt(totalVouches, 10) || 0);
  const targetChannelId = resolveOverallVouchChannelId(targetCreatorOrChannel);
  const prefix = getOverallVouchChannelPrefix(targetChannelId);
  const suffix = targetChannelId === getSharedVouchChannelId() ? getSharedVouchChannelSuffix() : "";
  return `${prefix}${String(safeTotal).padStart(getOverallVouchCounterPadLength(targetChannelId), "0")}${suffix}`;
}

function getVouchImportDelayMs() {
  return clampNumber(
    process.env.VOUCH_IMPORT_DELAY_MS || DEFAULT_VOUCH_IMPORT_DELAY_MS,
    MIN_VOUCH_IMPORT_DELAY_MS,
    MAX_VOUCH_IMPORT_DELAY_MS
  );
}

function getCustomerRoleIds() {
  return [
    SERVER_CONFIG.roles.customer,
    SERVER_CONFIG.roles.queueSpender,
    SERVER_CONFIG.roles.buyer
  ].filter((value, index, array) => /^\d{17,20}$/.test(value) && array.indexOf(value) === index);
}

function memberHasAnyRole(member, roleIds) {
  const targetRoleIds = Array.isArray(roleIds) ? roleIds : [];
  if (!member || targetRoleIds.length === 0) return false;

  if (member.roles?.cache) {
    return targetRoleIds.some((roleId) => member.roles.cache.has(roleId));
  }

  if (Array.isArray(member.roles)) {
    return targetRoleIds.some((roleId) => member.roles.includes(roleId));
  }

  return false;
}

function getCustomerRoleCheckResult(member) {
  const roleIds = getCustomerRoleIds();
  if (roleIds.length === 0) {
    return { required: false, hasRole: true, roleIds };
  }

  return {
    required: true,
    hasRole: memberHasAnyRole(member, roleIds),
    roleIds
  };
}

function getCreatorSeedConfigEntries() {
  return getConfiguredCreatorIdentities().map((creator) => ({
    key: creator.key,
    label: normalizeTextLower(creator.label),
    userId: creator.userId,
    initialCount: creator.initialVouchCount,
    legacyCounterKeys: creator.legacyCounterKeys || []
  }));
}

function getConfiguredSharedVouchCreators() {
  const seedEntries = getCreatorSeedConfigEntries();

  return getConfiguredVouchCreators().map((creator) => {
    const matchedSeed =
      seedEntries.find((entry) => creator.userIds.includes(entry.userId)) ||
      seedEntries.find((entry) => creator.aliases.includes(entry.label));
    const overallChannelId = matchedSeed
      ? getSharedVouchChannelId()
      : getVerifiedCreatorVouchChannelId() || getSharedVouchChannelId();

    return {
      ...creator,
      sharedChannelId: overallChannelId,
      overallChannelId,
      overallChannelPrefix:
        normalizeText(creator.channelNamePrefix) ||
        (matchedSeed ? getSharedVouchChannelPrefix() : getVerifiedCreatorVouchChannelPrefix()),
      initialCount:
        Math.max(0, Number.parseInt(matchedSeed?.initialCount, 10) || Number.parseInt(creator?.initialCount, 10) || 0),
      legacyCounterKeys: Array.isArray(matchedSeed?.legacyCounterKeys)
        ? matchedSeed.legacyCounterKeys
        : [],
      creatorUserId: creator.userIds[0] || matchedSeed?.userId || null,
      vouchGroup: matchedSeed ? "shared" : "verified_creator"
    };
  });
}

function getSharedVouchCreatorByValue(value) {
  const normalizedValue = normalizeTextLower(value);
  if (!normalizedValue) return null;

  return (
    getConfiguredSharedVouchCreators().find(
      (creator) => creator.value === normalizedValue || creator.aliases.includes(normalizedValue)
    ) || null
  );
}

function getSharedVouchCreatorByUserId(userId) {
  const normalizedUserId = normalizeText(userId);
  if (!normalizedUserId) return null;

  return (
    getConfiguredSharedVouchCreators().find((creator) => creator.userIds.includes(normalizedUserId)) || null
  );
}

function buildCreatorCounterKey(creatorKey) {
  return `creator-vouches:${normalizeTextLower(creatorKey) || "unknown"}`;
}

function getManualAdjustmentCounterKey(targetCreatorOrChannel = null) {
  const targetChannelId = resolveOverallVouchChannelId(targetCreatorOrChannel);
  if (!targetChannelId || targetChannelId === getSharedVouchChannelId()) {
    return "creator-vouches:_manual_adjustment";
  }

  return `creator-vouches:_manual_adjustment:${targetChannelId}`;
}

function formatVouchNumber(value) {
  const safeValue = Math.max(0, Number.parseInt(value, 10) || 0);
  return String(safeValue).padStart(4, "0");
}

function getCreatorsForOverallChannel(targetCreatorOrChannel = null) {
  const targetChannelId = resolveOverallVouchChannelId(targetCreatorOrChannel);
  return getConfiguredSharedVouchCreators().filter(
    (creator) => resolveOverallVouchChannelId(creator) === targetChannelId
  );
}

function getKnownOverallVouchChannelIds() {
  return [...new Set(
    [
      getSharedVouchChannelId(),
      getVerifiedCreatorVouchChannelId(),
      ...getConfiguredSharedVouchCreators().map((creator) => resolveOverallVouchChannelId(creator))
    ].filter(Boolean)
  )];
}

async function fetchSharedVouchChannel(guild, targetCreatorOrChannel = null) {
  const channelId = resolveOverallVouchChannelId(targetCreatorOrChannel);
  if (!guild || !channelId) return null;

  return (
    guild.channels.cache.get(channelId) ||
    (await guild.channels.fetch(channelId).catch(() => null))
  );
}

async function ensureCreatorCountersInitialized(guildId) {
  const creators = getConfiguredSharedVouchCreators();
  for (const creator of creators) {
    const counterKey = buildCreatorCounterKey(creator.value);
    const existingDoc = await getVouchCounterDocument(guildId, counterKey);
    if (existingDoc) continue;

    let startingTotal = creator.initialCount;
    for (const legacyKey of creator.legacyCounterKeys || []) {
      const legacyDoc = await getVouchCounterDocument(
        guildId,
        buildCreatorCounterKey(legacyKey)
      ).catch(() => null);
      const legacyTotal = Number.parseInt(legacyDoc?.totalVouches, 10);
      if (Number.isSafeInteger(legacyTotal) && legacyTotal >= 0) {
        startingTotal = legacyTotal;
        break;
      }
    }

    await setVouchCounterTotal(guildId, counterKey, startingTotal, {
      creatorKey: creator.value,
      creatorName: creator.label,
        channelId: counterKey
      }).catch(() => null);
  }
}

function isCreatorCounterDocument(doc, targetCreatorOrChannel = null) {
  const creatorKey = normalizeTextLower(doc?.creatorKey);
  if (!creatorKey || creatorKey === "_manual_adjustment" || creatorKey === "shared_total") {
    return false;
  }

  const configuredCreatorKeys = new Set(
    getCreatorsForOverallChannel(targetCreatorOrChannel)
      .map((creator) => normalizeTextLower(creator?.value))
      .filter(Boolean)
  );

  return configuredCreatorKeys.has(creatorKey);
}

function sumCreatorCounterTotals(counterDocs, targetCreatorOrChannel = null) {
  return (Array.isArray(counterDocs) ? counterDocs : [])
    .filter((doc) => isCreatorCounterDocument(doc, targetCreatorOrChannel))
    .reduce((sum, doc) => sum + (Number.parseInt(doc?.totalVouches, 10) || 0), 0);
}

function getManualAdjustmentTotal(counterDocs, targetCreatorOrChannel = null) {
  const targetCounterKey = getManualAdjustmentCounterKey(targetCreatorOrChannel);
  const manualDoc = (Array.isArray(counterDocs) ? counterDocs : []).find(
    (doc) => normalizeText(doc?.channelId) === targetCounterKey
  );
  return Number.parseInt(manualDoc?.totalVouches, 10) || 0;
}

async function syncSharedVouchTotal(guild, targetCreatorOrChannel = null) {
  const guildId = normalizeText(guild?.id);
  const targetChannelId = resolveOverallVouchChannelId(targetCreatorOrChannel);
  if (!guildId) {
    return { ok: false, totalVouches: null, channel: null };
  }

  await ensureCreatorCountersInitialized(guildId);

  const counterDocs = await loadVouchCounterDocumentsByGuild(guildId);
  const targetCreators = getCreatorsForOverallChannel(targetChannelId);
  const creatorTotal = sumCreatorCounterTotals(counterDocs, targetChannelId);
  // A single creator counter is already the complete total. With multiple creators,
  // the shared total is their sum plus any explicit /vouchcounter adjustment.
  const manualAdjustment = targetCreators.length === 1
    ? 0
    : getManualAdjustmentTotal(counterDocs, targetChannelId);
  const totalVouches = Math.max(0, creatorTotal + manualAdjustment);

  const savedSharedTotal = await setVouchCounterTotal(guildId, targetChannelId, totalVouches, {
    channelId: targetChannelId,
    creatorKey: "shared_total",
    creatorName: "shared total"
  }).catch(() => null);

  const channel = await fetchSharedVouchChannel(guild, targetChannelId);
  if (!savedSharedTotal?.ok) {
    return {
      ok: false,
      channelId: targetChannelId,
      totalVouches: null,
      creatorTotal: null,
      manualAdjustment: null,
      channel
    };
  }

  const targetName = buildSharedVouchChannelName(totalVouches, targetChannelId, channel);
  if (channel?.isTextBased?.() && typeof channel.setName === "function" && channel.name !== targetName) {
    await channel.setName(targetName, "Sync shared vouch counter").catch(() => null);
  }

  return {
    ok: true,
    channelId: targetChannelId,
    totalVouches,
    creatorTotal,
    manualAdjustment,
    channel
  };
}

async function restoreSavedSharedVouchTotal(guild, targetCreatorOrChannel = null) {
  const guildId = normalizeText(guild?.id);
  const targetChannelId = resolveOverallVouchChannelId(targetCreatorOrChannel);
  if (!guildId || !targetChannelId) {
    return { ok: false, reason: "missing_target", totalVouches: null, channel: null };
  }

  const savedSharedTotal = await getVouchCounterDocument(guildId, targetChannelId).catch(() => null);
  const totalVouches = Number.parseInt(savedSharedTotal?.totalVouches, 10);
  const channel = await fetchSharedVouchChannel(guild, targetChannelId);

  // Startup must never derive a new count from creator counters. If no saved
  // shared total exists yet, leave the current channel name untouched.
  if (!Number.isSafeInteger(totalVouches) || totalVouches < 0) {
    return {
      ok: false,
      reason: "missing_saved_total",
      channelId: targetChannelId,
      totalVouches: null,
      channel
    };
  }

  const targetName = buildSharedVouchChannelName(totalVouches, targetChannelId, channel);
  if (channel?.isTextBased?.() && typeof channel.setName === "function" && channel.name !== targetName) {
    await channel.setName(targetName, "Restore saved vouch counter").catch(() => null);
  }

  return {
    ok: true,
    preserved: true,
    channelId: targetChannelId,
    totalVouches,
    channel
  };
}

async function syncAllVouchTotals(guild, options = {}) {
  const preserveStoredTotals = options?.preserveStoredTotals === true;
  const states = [];
  for (const channelId of getKnownOverallVouchChannelIds()) {
    const state = preserveStoredTotals
      ? await restoreSavedSharedVouchTotal(guild, channelId).catch(() => null)
      : await syncSharedVouchTotal(guild, channelId).catch(() => null);
    if (state) states.push(state);
  }
  return states;
}

async function assignNextCreatorVouchNumber(guild, creator) {
  const guildId = normalizeText(guild?.id);
  if (!guildId || !creator?.value) {
    return { ok: false, vouchNumber: null, totalVouches: null };
  }

  await ensureCreatorCountersInitialized(guildId);

  const incremented = await incrementVouchCounterTotal(guildId, buildCreatorCounterKey(creator.value), 1, {
    creatorKey: creator.value,
    creatorName: creator.label,
    channelId: buildCreatorCounterKey(creator.value)
  });
  if (!incremented?.ok || !Number.isSafeInteger(incremented.totalVouches)) {
    return { ok: false, vouchNumber: null, totalVouches: null };
  }

  const sharedState = await syncSharedVouchTotal(guild, creator);
  return {
    ok: true,
    vouchNumber: incremented.totalVouches,
    totalVouches: sharedState.totalVouches,
    sharedState
  };
}

async function setCreatorVouchNumber(guildId, creator, vouchNumber) {
  if (!guildId || !creator?.value) return { ok: false, vouchNumber: null };

  return setVouchCounterTotal(guildId, buildCreatorCounterKey(creator.value), Math.max(0, Number.parseInt(vouchNumber, 10) || 0), {
    creatorKey: creator.value,
    creatorName: creator.label,
    channelId: buildCreatorCounterKey(creator.value)
  });
}

async function setSharedVouchTotalTarget(guild, desiredTotal, targetCreatorOrChannel = null) {
  const guildId = normalizeText(guild?.id);
  const targetChannelId = resolveOverallVouchChannelId(targetCreatorOrChannel);
  const safeDesiredTotal = Math.max(0, Number.parseInt(desiredTotal, 10) || 0);
  if (!guildId) return { ok: false, totalVouches: null };

  await ensureCreatorCountersInitialized(guildId);
  const targetCreators = getCreatorsForOverallChannel(targetChannelId);

  if (targetCreators.length === 1) {
    const creatorUpdated = await setCreatorVouchNumber(
      guildId,
      targetCreators[0],
      safeDesiredTotal
    ).catch(() => null);
    if (!creatorUpdated?.ok) {
      return { ok: false, totalVouches: null };
    }

    // This document belonged to the removed multi-creator counter model. It is
    // no longer included in the total, but clear it so the stored data agrees.
    await setVouchCounterTotal(guildId, getManualAdjustmentCounterKey(targetChannelId), 0, {
      channelId: getManualAdjustmentCounterKey(targetChannelId),
      creatorKey: "_manual_adjustment",
      creatorName: "manual adjustment"
    }).catch(() => null);

    return syncSharedVouchTotal(guild, targetChannelId);
  }

  const counterDocs = await loadVouchCounterDocumentsByGuild(guildId);
  const creatorTotal = sumCreatorCounterTotals(counterDocs, targetChannelId);
  const manualAdjustment = safeDesiredTotal - creatorTotal;

  const adjustmentUpdated = await setVouchCounterTotal(
    guildId,
    getManualAdjustmentCounterKey(targetChannelId),
    manualAdjustment,
    {
      channelId: getManualAdjustmentCounterKey(targetChannelId),
      creatorKey: "_manual_adjustment",
      creatorName: "manual adjustment"
    }
  ).catch(() => null);
  if (!adjustmentUpdated?.ok) {
    return { ok: false, totalVouches: null };
  }

  return syncSharedVouchTotal(guild, targetChannelId);
}

async function addSharedVouchTotal(guild, amountToAdd, targetCreatorOrChannel = null) {
  const currentState = await syncSharedVouchTotal(guild, targetCreatorOrChannel);
  if (!currentState?.ok) return { ok: false, totalVouches: null };
  return setSharedVouchTotalTarget(
    guild,
    currentState.totalVouches + (Number.parseInt(amountToAdd, 10) || 0),
    targetCreatorOrChannel
  );
}

async function resetSharedVouchTotal(guild, targetCreatorOrChannel = null) {
  const guildId = normalizeText(guild?.id);
  const targetChannelId = resolveOverallVouchChannelId(targetCreatorOrChannel);
  if (!guildId) return { ok: false, totalVouches: null };

  await ensureCreatorCountersInitialized(guildId);

  for (const creator of getCreatorsForOverallChannel(targetChannelId)) {
    await setCreatorVouchNumber(guildId, creator, 0).catch(() => null);
  }

  await setVouchCounterTotal(guildId, getManualAdjustmentCounterKey(targetChannelId), 0, {
    channelId: getManualAdjustmentCounterKey(targetChannelId),
    creatorKey: "_manual_adjustment",
    creatorName: "manual adjustment"
  }).catch(() => null);

  await setVouchCounterTotal(guildId, targetChannelId, 0, {
    channelId: targetChannelId,
    creatorKey: "shared_total",
    creatorName: "shared total"
  }).catch(() => null);

  return syncSharedVouchTotal(guild, targetChannelId);
}

async function resetAllVouchTotals(guild) {
  const states = [];
  for (const channelId of getKnownOverallVouchChannelIds()) {
    const state = await resetSharedVouchTotal(guild, channelId).catch(() => null);
    if (state) states.push(state);
  }
  return states;
}

function collectMessageSearchText(message) {
  const parts = [];
  const pushValue = (value) => {
    const text = normalizeText(value);
    if (text) parts.push(text);
  };

  pushValue(message?.content);
  for (const embed of Array.isArray(message?.embeds) ? message.embeds : []) {
    pushValue(embed?.title);
    pushValue(embed?.description);
    for (const field of Array.isArray(embed?.fields) ? embed.fields : []) {
      pushValue(field?.name);
      pushValue(field?.value);
    }
    pushValue(embed?.footer?.text);
  }

  return parts.join("\n");
}

function cleanExtractedText(value) {
  const cleaned = normalizeText(value)
    .replace(/```+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  const lowered = cleaned.toLowerCase();
  if (
    lowered.includes("details saved, return to the original message to press done") ||
    lowered.includes("you can send more order details now. press done again when you're ready") ||
    lowered.includes("use .order if you need to add details") ||
    lowered.includes("press done when ready")
  ) {
    return "";
  }

  return cleaned;
}

function extractLabelValue(text, labels) {
  const sourceText = String(text || "");
  const labelList = Array.isArray(labels) ? labels : [labels];

  for (const label of labelList) {
    const escapedLabel = String(label || "").trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!escapedLabel) continue;

    const match = sourceText.match(new RegExp(`${escapedLabel}\\s*:?\\s*([^\\n\\r]+)`, "i"));
    const value = cleanExtractedText(match?.[1]);
    if (value) return value;
  }

  return "";
}

function extractOrderGuessFromText(text) {
  const directOrder =
    extractLabelValue(text, [
      "order",
      "item purchased",
      "item / service",
      "item / currency",
      "specific item / pet",
      "premade / asset / support",
      "item wanted",
      "item type",
      "item",
      "items",
      "order details",
      "item name/details",
      "item details",
      "what item(s) are you ordering",
      "what are you buying",
      "service",
      "game"
    ]) ||
    extractLabelValue(text, ["text / name"]);

  if (directOrder) return directOrder;

  const ugcTextName = extractLabelValue(text, ["text / name"]);
  const ugcStyle = extractLabelValue(text, ["style / theme", "style/theme"]);
  if (ugcTextName && ugcStyle) {
    return `${ugcTextName} / ${ugcStyle}`;
  }

  return "";
}

function scoreOrderGuessCandidate(message, text, targetUserId, candidate) {
  let score = 0;
  if (message?.author?.bot) score += 4;
  if (targetUserId && String(message?.author?.id || "") === String(targetUserId)) score += 2;
  if (/order summary|order receipt|item form|ugc form|support ticket/i.test(text)) score += 4;
  if (/text \/ name|item details|order details|item purchased/i.test(text)) score += 2;
  if (candidate) score += 2;
  return score;
}

async function guessOrderFromTicket(ticketChannel, ticketOwnerId = null) {
  const fallbackText = PLAIN_TEXT_COPY.commands.order?.states?.notAvailable || "N/A";
  const guildId = normalizeText(ticketChannel?.guild?.id);
  const ownerId = normalizeText(ticketOwnerId);
  const channelId = normalizeText(ticketChannel?.id);

  if (channelId) {
    const queueEntry = await loadTicketQueueEntry(channelId).catch(() => null);
    const queueEntryOrder = cleanExtractedText(queueEntry?.orderItems);
    if (hasMeaningfulText(queueEntryOrder, { minimumAlphanumericCharacters: 2 })) return queueEntryOrder;
  }

  if (guildId && ownerId) {
    const queueSnapshot = await getTicketQueueSnapshotByOwner(guildId, ownerId).catch(() => null);
    const queueOrder = cleanExtractedText(queueSnapshot?.orderItems);
    if (hasMeaningfulText(queueOrder, { minimumAlphanumericCharacters: 2 })) return queueOrder;
  }

  if (!ticketChannel?.messages?.fetch) {
    return fallbackText;
  }

  const candidates = [];
  let before = null;
  let remaining = 150;

  while (remaining > 0) {
    const batch = await ticketChannel.messages
      .fetch({ limit: Math.min(100, remaining), before })
      .catch(() => null);
    if (!batch?.size) break;

    for (const message of batch.values()) {
      const text = collectMessageSearchText(message);
      const candidate = extractOrderGuessFromText(text);
      if (!hasMeaningfulText(candidate, { minimumAlphanumericCharacters: 2 })) continue;

      candidates.push({
        value: candidate,
        score: scoreOrderGuessCandidate(message, text, ownerId, candidate),
        createdTimestamp: Number(message?.createdTimestamp || 0)
      });
    }

    const oldestMessage = batch.last();
    if (!oldestMessage?.id || batch.size < Math.min(100, remaining)) break;
    before = oldestMessage.id;
    remaining -= batch.size;
  }

  if (!candidates.length) return fallbackText;

  candidates.sort((left, right) => {
    if (right.score !== left.score) return right.score - left.score;
    return right.createdTimestamp - left.createdTimestamp;
  });

  return candidates[0]?.value || fallbackText;
}

function normalizeUserReference(rawValue) {
  const rawText = normalizeText(rawValue);
  const mentionMatch = rawText.match(/^<@!?(\d{17,20})>$/);
  if (mentionMatch?.[1]) {
    return {
      userId: mentionMatch[1],
      buyerText: null
    };
  }

  if (/^\d{17,20}$/.test(rawText)) {
    return {
      userId: rawText,
      buyerText: null
    };
  }

  return {
    userId: null,
    buyerText: rawText || null
  };
}

function formatBuyerDisplay(userId, buyerText = null) {
  if (userId) return `<@${userId}>`;
  return normalizeText(buyerText) || "unknown";
}

function escapeVouchDisplayText(value, { multilineQuote = false } = {}) {
  const escaped = normalizeText(value)
    .replace(/\\/g, "\\\\")
    .replace(/([*_~`|])/g, "\\$1");
  return multilineQuote ? escaped.replace(/\r?\n/g, "\n> ") : escaped.replace(/\r?\n/g, " ");
}

function escapeVouchIdentity(value) {
  const normalized = normalizeText(value);
  return /^<@!?\d{17,20}>$/.test(normalized)
    ? normalized
    : escapeVouchDisplayText(normalized);
}

function buildVouchDescription({
  creatorMention,
  buyerDisplay,
  orderType,
  rating,
  feedback
}) {
  const safeCreator = escapeVouchIdentity(creatorMention);
  const safeBuyer = escapeVouchIdentity(buyerDisplay);
  const safeOrderType = escapeVouchDisplayText(orderType) || PLAIN_TEXT_COPY.commands.order?.states?.notAvailable || "N/A";
  const safeRating = escapeVouchDisplayText(rating) || "N/A";
  const safeFeedback = escapeVouchDisplayText(feedback, { multilineQuote: true }) || "N/A";

  return EMBED_COPY.commands.vouch.message({
    creator: safeCreator,
    creatorMention: safeCreator,
    buyer: safeBuyer,
    user: safeBuyer,
    orderType: safeOrderType,
    rating: safeRating,
    rate: safeRating,
    feedback: safeFeedback,
    comments: safeFeedback,
    vouchTitle: "new vouch",
    userId: safeCreator
  });
}

function buildVouchEmbed({
  creator,
  buyerUserId,
  buyerText,
  orderType,
  rating,
  feedback,
  proofAttachmentName = null,
  proofUrl = null
}) {
  const creatorMention = creator?.creatorUserId ? `<@${creator.creatorUserId}>` : creator?.label || "unknown";
  const buyerDisplay = formatBuyerDisplay(buyerUserId, buyerText);
  const embed = new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      buildVouchDescription({
        creatorMention,
        buyerDisplay,
        orderType,
        rating,
        feedback
      })
    );

  if (proofAttachmentName) {
    embed.setImage(`attachment://${proofAttachmentName}`);
  } else if (proofUrl) {
    embed.setImage(proofUrl);
  }

  return embed;
}

function getAttachmentExtension(attachment, contentType = "") {
  const attachmentName = normalizeText(attachment?.name);
  const fromName = path.extname(attachmentName);
  if (fromName) return fromName.toLowerCase();

  if (/png/i.test(contentType)) return ".png";
  if (/jpe?g/i.test(contentType)) return ".jpg";
  if (/gif/i.test(contentType)) return ".gif";
  if (/webp/i.test(contentType)) return ".webp";
  if (/bmp/i.test(contentType)) return ".bmp";
  if (/avif/i.test(contentType)) return ".avif";
  return ".png";
}

async function buildSavedProofAttachment(attachment) {
  if (!attachment?.url) return null;

  try {
    const response = await fetch(attachment.url);
    if (!response.ok) return null;

    const contentType = response.headers.get("content-type") || attachment.contentType || "";
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) return null;

    const extension = getAttachmentExtension(attachment, contentType);
    const filename = `vouch-proof-${Date.now()}${extension}`;
    return {
      attachment: new AttachmentBuilder(buffer, { name: filename }),
      filename
    };
  } catch {
    return null;
  }
}

function parseVouchMessage(message) {
  const description = normalizeText(message?.embeds?.[0]?.description || message?.content || "");
  if (!description) return null;

  const creatorMatch =
    description.match(/\*\*creator\*\*\s*:\s*(.+?)ㆍ(\d{1,6})/i) ||
    description.match(/\*\*creator\*\*\s*:\s*(.+?)\s+(\d{1,6})/i);
  const buyerMatch = description.match(/\*\*buyer\*\*\s*:\s*([^\n\r]+)/i);
  const orderMatch =
    description.match(/\*\*order\*\*\s*:\s*([^\n\r]+)/i) ||
    description.match(/item purchased\s*:\s*([^\n\r]+)/i);
  const rateMatch =
    description.match(/\*\*rate\*\*\s*:\s*([^\n\r]+)/i) ||
    description.match(/rating\s*:?\s*([^\n\r]+)/i);
  const feedbackMatch =
    description.match(/\*\*feedback\*\*\s*:\s*([^\n\r]+)/i) ||
    description.match(/experience\s*:\s*([^\n\r]+)/i);

  if (!creatorMatch?.[1] || !orderMatch?.[1] || !rateMatch?.[1] || !feedbackMatch?.[1]) {
    return null;
  }

  const creatorUserIdMatch = creatorMatch[1].match(/<@!?(\d{17,20})>/);
  const buyerRef = normalizeUserReference(buyerMatch?.[1] || "");

  return {
    creatorUserId: creatorUserIdMatch?.[1] || null,
    creatorDisplay: cleanExtractedText(creatorMatch[1]),
    vouchNumber: Number.parseInt(creatorMatch[2], 10) || 0,
    buyerUserId: buyerRef.userId,
    buyerText: buyerRef.buyerText,
    orderType: cleanExtractedText(orderMatch[1]),
    rate: cleanExtractedText(rateMatch[1]),
    feedback: cleanExtractedText(feedbackMatch[1]),
    proofUrl: message?.attachments?.first?.()?.url || message?.embeds?.[0]?.image?.url || null
  };
}

function sleep(ms) {
  const safeMs = Math.max(0, Number.parseInt(ms, 10) || 0);
  if (!safeMs) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, safeMs));
}

module.exports = {
  assignNextCreatorVouchNumber,
  addSharedVouchTotal,
  buildCreatorCounterKey,
  buildSavedProofAttachment,
  buildSharedVouchChannelName,
  buildVouchEmbed,
  fetchSharedVouchChannel,
  formatBuyerDisplay,
  formatVouchNumber,
  getConfiguredSharedVouchCreators,
  getCustomerRoleCheckResult,
  getKnownOverallVouchChannelIds,
  getManualAdjustmentCounterKey,
  getSharedVouchChannelId,
  getSharedVouchCreatorByUserId,
  getSharedVouchCreatorByValue,
  getVouchImportDelayMs,
  getVerifiedCreatorVouchChannelId,
  guessOrderFromTicket,
  normalizeUserReference,
  parseVouchMessage,
  resetAllVouchTotals,
  resetSharedVouchTotal,
  restoreSavedSharedVouchTotal,
  setCreatorVouchNumber,
  setSharedVouchTotalTarget,
  sleep,
  syncAllVouchTotals,
  syncSharedVouchTotal
};
