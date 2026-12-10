const {
  SlashCommandBuilder,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  MessageType,
  PermissionFlagsBits
} = require("discord.js");
const { isDeepStrictEqual } = require("node:util");
const {
  getTicketQueuePosition,
  loadTicketQueueEntry,
  upsertTicketQueueEntry,
  setTicketQueueOrderStatus
} = require("../services/stateStore");
const {
  safeInteractionDeferReply,
  safeInteractionReply
} = require("../utils/interactionResponses");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { refreshTicketStatusPanel } = require("../utils/ticketStatusPanel");
const { hasMeaningfulText } = require("../utils/contentValidation");
const { SERVER_CONFIG } = require("../config/server");
const { memberHasAdminRole } = require("../utils/adminRole");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;
const SELLER_ROLE_ID = SERVER_CONFIG.roles.seller;
const ORDER_CONTROL_ROLE_IDS = SERVER_CONFIG.roles.orderControl;
const ORDER_COMMAND_CHANNEL_ID = SERVER_CONFIG.channels.orderCommand;
const ORDER_QUEUE_CHANNEL_ID = SERVER_CONFIG.channels.orderQueue;
const LEGACY_ORDER_PANEL_CHANNEL_ID = SERVER_CONFIG.channels.legacyOrderPanel;
const ORDER_PANEL_READ_CHANNEL_IDS = [
  ORDER_QUEUE_CHANNEL_ID,
  ORDER_COMMAND_CHANNEL_ID,
  LEGACY_ORDER_PANEL_CHANNEL_ID
].filter(Boolean);

const ORDER_UPDATE_BUTTON_PREFIX = "order:update:";
const ORDER_ACTION_BUTTON_PREFIX = "order:action:";
const ORDER_BUTTON_PAID = `${ORDER_UPDATE_BUTTON_PREFIX}paid`;
const ORDER_BUTTON_STARTED = `${ORDER_UPDATE_BUTTON_PREFIX}started`;
const ORDER_BUTTON_FINISHED = `${ORDER_UPDATE_BUTTON_PREFIX}finished`;
const ORDER_BUTTON_VOUCH = `${ORDER_ACTION_BUTTON_PREFIX}vouch`;
const ORDER_BUTTON_WAITLIST = `${ORDER_ACTION_BUTTON_PREFIX}waitlist`;
const ORDER_STATUS_SELECT_ID = "order:update_select";
const ORDER_STATUS_REACTION_KEYS = ["paid", "started", "finished"];

function getOrderCardValueCache(client) {
  if (!client) return null;
  if (!client.orderCardValueCache) client.orderCardValueCache = new Map();
  return client.orderCardValueCache;
}

function isWorkflowPromptOrderValue(value) {
  const text = String(value || "").trim().toLowerCase();
  if (!text) return false;

  return (
    text.includes("details saved, return to the original message to press done") ||
    text.includes("you can send more order details now. press done again when you're ready") ||
    text.includes("use .order if you need to add details") ||
    text.includes("press done when ready")
  );
}

function isMeaningfulOrderValue(value) {
  const text = String(value || "").trim();
  return Boolean(text) && text !== PLAIN_TEXT_COPY.commands.order.states.notAvailable && !isWorkflowPromptOrderValue(text);
}

function cacheOrderCardValues(client, messageId, values) {
  const cache = getOrderCardValueCache(client);
  const id = String(messageId || "").trim();
  if (!cache || !id || !values) return;

  const nextValues = {
    orderDetails: isMeaningfulOrderValue(values.orderDetails) ? String(values.orderDetails).trim() : null,
    paymentMethod: isMeaningfulOrderValue(values.paymentMethod) ? String(values.paymentMethod).trim() : null,
    total: isMeaningfulOrderValue(values.total) ? String(values.total).trim() : null
  };

  if (!Object.values(nextValues).some(Boolean)) return;
  cache.set(id, nextValues);
}

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.order.error(message));
}

function normalizeOrderStatusLabel(statusLabel) {
  const value = String(statusLabel || "").trim();
  return value || PLAIN_TEXT_COPY.commands.order.states.noted;
}

function getOrderStatusStage(statusLabel) {
  const normalized = String(statusLabel || "").trim().toLowerCase();
  if (/finished|completed|done/.test(normalized)) return "finished";
  if (/work\s*in\s*progress|in[_ -]?progress|started/.test(normalized)) return "started";
  return "paid";
}

function getOrderStatusEmoji(statusLabel) {
  const stage = getOrderStatusStage(statusLabel);
  return String(PLAIN_TEXT_COPY.commands.order.selectOptionEmojis?.[stage] || "").trim();
}

function buildOrderEmbed({ customerMention, items, fastpass, paymentMethod, ticketChannelMention, statusLabel }) {
  const safeCustomerMention =
    String(customerMention || "").trim() || PLAIN_TEXT_COPY.commands.order.states.unknownCustomer;
  const safeItems = sanitizeOrderFieldValue(items) || PLAIN_TEXT_COPY.commands.order.states.notAvailable;
  const safeTicketChannelMention =
    String(ticketChannelMention || "").trim() || PLAIN_TEXT_COPY.commands.order.states.notAvailable;
  const safeFastpass = /^(?:yes|no)$/i.test(String(fastpass || "").trim())
    ? String(fastpass).trim().toLowerCase()
    : "no";

  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      EMBED_COPY.commands.order.card({
        customerMention: safeCustomerMention,
        items: safeItems,
        fastpass: safeFastpass,
        paymentMethod: sanitizeOrderFieldValue(paymentMethod) || PLAIN_TEXT_COPY.commands.order.states.notAvailable,
        ticketChannelMention: safeTicketChannelMention,
        statusEmoji: getOrderStatusEmoji(statusLabel)
      })
    );
}

function normalizeQueueNumberForDisplay(value, withHash = false) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return withHash
      ? PLAIN_TEXT_COPY.commands.order.states.pendingWithHash
      : PLAIN_TEXT_COPY.commands.order.states.pending;
  }
  return withHash ? `#${parsed}` : String(parsed);
}

async function getOrderQueueSnapshot(guildId, ticketChannel) {
  const queueResult = await getTicketQueuePosition(guildId, ticketChannel?.id).catch(() => null);
  const queueNumber = Number.isSafeInteger(queueResult?.queueNumber) && queueResult.queueNumber > 0 ? queueResult.queueNumber : null;
  const ordersAhead =
    Number.isSafeInteger(queueResult?.ordersAhead) && queueResult.ordersAhead >= 0 ? queueResult.ordersAhead : null;

  if (queueNumber !== null && ordersAhead !== null) {
    return { orderNumber: queueNumber, ordersAhead };
  }

  const totalInQueue = Number.isSafeInteger(queueResult?.totalInQueue) && queueResult.totalInQueue >= 0 ? queueResult.totalInQueue : 0;
  return {
    orderNumber: totalInQueue + 1,
    ordersAhead: totalInQueue
  };
}

function buildOrderWaitlistPlacedEmbed(customerUserId, orderNumber, ordersAhead) {
  const customerMention =
    customerUserId ? `<@${customerUserId}>` : PLAIN_TEXT_COPY.commands.order.states.genericUser;
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      EMBED_COPY.commands.order.waitlistPlaced({
        customerMention,
        orderNumber: normalizeQueueNumberForDisplay(orderNumber, true),
        ordersAhead: normalizeQueueNumberForDisplay(ordersAhead)
      })
    );
}

function buildOrderCurrentQueueEmbed(orderNumber, ordersAhead) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      EMBED_COPY.commands.order.currentQueue({
        orderNumber: normalizeQueueNumberForDisplay(orderNumber, true),
        ordersAhead: normalizeQueueNumberForDisplay(ordersAhead)
      })
    );
}

function sanitizeOrderFieldValue(rawValue) {
  return String(rawValue || "")
    .trim()
    .replace(/^[\s꒰꒱]+/u, "")
    .replace(/[\s꒰꒱]+$/u, "")
    .trim();
}

function extractOrderLineValue(description, markers) {
  const text = String(description || "");
  const markerList = Array.isArray(markers) ? markers : [markers];

  for (const marker of markerList) {
    const markerText = String(marker || "");
    if (!markerText) continue;
    const markerIndex = text.toLowerCase().indexOf(markerText.toLowerCase());
    if (markerIndex === -1) continue;

    const afterMarker = text.slice(markerIndex + markerText.length);
    const line = afterMarker.split("\n")[0] || "";
    return sanitizeOrderFieldValue(line.replace(/^.*?>\s*/, ""));
  }

  return "";
}

function extractOrderLabelValue(description, labels) {
  const text = String(description || "");
  const labelList = Array.isArray(labels) ? labels : [labels];

  for (const label of labelList) {
    const labelText = String(label || "").trim();
    if (!labelText) continue;

    const escapedLabel = labelText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = text.match(new RegExp(`${escapedLabel}\\s*:\\s*([^\\n\\r]+)`, "i"));
    const value = sanitizeOrderFieldValue(match?.[1]);
    if (value) return value;
  }

  return "";
}

function collectOrderMessageText(message) {
  const parts = [];
  const pushPart = (value) => {
    const text = String(value || "").trim();
    if (text) parts.push(text);
  };

  pushPart(message?.content);

  for (const embed of Array.isArray(message?.embeds) ? message.embeds : []) {
    pushPart(embed?.title);
    pushPart(embed?.description);

    for (const field of Array.isArray(embed?.fields) ? embed.fields : []) {
      pushPart(field?.name);
      pushPart(field?.value);
    }

    pushPart(embed?.footer?.text);
  }

  return parts.join("\n");
}

function cleanExtractedOrderValue(field, value) {
  let text = sanitizeOrderFieldValue(value)
    .replace(/```+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!text) return "";

  if (field === "paymentMethod") {
    text = text
      .replace(/\s*<a?:[^>]+>\s*&[\s\S]*$/i, "")
      .replace(/\s*&\s*(?:<a?:[^>]+>\s*)?(?:\*\*)?(?:item|order details)\.?\b[\s\S]*$/i, "")
      .replace(/\s*\*\*(?:qt|item)\b[\s\S]*$/i, "")
      .replace(/\s*&\s*$/i, "")
      .trim();
  }

  if (field === "orderDetails") {
    text = text
      .replace(/^&\s*/, "")
      .replace(/^(?:<a?:[^>]+>\s*)+/, "")
      .replace(/\s*<:dnsnwerdi:1499457508660478192>[\s\S]*$/i, "")
      .replace(/\s*\*\*total\.?\*\*[\s\S]*$/i, "")
      .replace(/\s*total\.\s*[\s\S]*$/i, "")
      .trim();
  }

  if (field === "total") {
    text = text.replace(/\s*<a?:[^>]+>[\s\S]*$/i, "").trim();
  }

  return text;
}

function extractOrderValuesFromText(rawText) {
  const description = String(rawText || "");
  const currentCardItemMatch = description.match(
    /♡‿・\s*items ordered[^\n]*\n[^\n]*♡\s*(.*?)\s*~\s*\.ᐟ/i
  );
  const legacyPaymentMatch =
    description.match(/\*\*pymt\*\*\s*:\s*([\s\S]*?)(?:\s*<a?:[^>]+>\s*&|\s*&\s*(?:<a?:[^>]+>\s*)?(?:item|order details)\b|\s*\*\*qt\b|```|\n|$)/i) ||
    description.match(/pymt\s*:\s*([\s\S]*?)(?:\s*&\s*(?:<a?:[^>]+>\s*)?(?:item|order details)\b|\n|$)/i) ||
    description.match(/payment method\s*:\s*([\s\S]*?)(?:\s*&\s*(?:<a?:[^>]+>\s*)?(?:item|order details)\b|\n|$)/i);
  const legacyCombinedItemMatch =
    description.match(/&\s*(?:<a?:[^>]+>\s*)?(?:item|order details)\.?\s*:?\s*([\s\S]*?)(?:\s*\*\*total\.?\*\*|\s*total\.\s*|\n|```|$)/i);
  const legacyItemMatch =
    description.match(/\*\*item\*\*\s*:\s*([\s\S]*?)(?:\s*<:dnsnwerdi:1499457508660478192>|\s*\*\*total\.?\*\*|\n)/i) ||
    description.match(/\*\*order details\*\*\s*:\s*([\s\S]*?)(?:\s*\*\*total\.?\*\*|\n|$)/i) ||
    description.match(/item\s*:\s*([\s\S]*?)\s*<:dnsnwerdi:1499457508660478192>/i) ||
    description.match(/order details\s*:\s*([\s\S]*?)(?:\n|$)/i);
  const legacyTotalMatch =
    description.match(/\*\*total\*\*\s*:\s*([^\n\r]+)/i) ||
    description.match(/\*\*total\.?\*\*\s*:?\s*([^\n\r`<]+)/i) ||
    description.match(/total\.\s*([^\n\r]+)/i);

  const orderDetails =
    cleanExtractedOrderValue("orderDetails", description.match(/requested goodies\s*:\s*\n-#\s*﹒ꘓꘓ\s*([^\n]+)/i)?.[1]) ||
    cleanExtractedOrderValue("orderDetails", currentCardItemMatch?.[1]) ||
    cleanExtractedOrderValue("orderDetails", legacyCombinedItemMatch?.[1]) ||
    cleanExtractedOrderValue("orderDetails", legacyItemMatch?.[1]) ||
    cleanExtractedOrderValue(
      "orderDetails",
      extractOrderLineValue(description, [
        "**item** :",
        "item :",
        "item.",
        "items ::",
        "**items** ::",
        "**order details** :",
        "order details :",
        "order details:",
        "**order details**:",
        "**text / name:**",
        "text / name:",
        "**text / name**:",
        "text / name :",
        "item name/details:",
        "୨୧ item name/details:",
        "what item(s) are you ordering:",
        "୨୧ item details:",
        "item details:"
      ])
    ) ||
    cleanExtractedOrderValue(
      "orderDetails",
      extractOrderLabelValue(description, [
        "item",
        "items",
        "order",
        "order details",
        "item name/details",
        "item details",
        "text / name"
      ])
    ) ||
    PLAIN_TEXT_COPY.commands.order.states.notAvailable;
  const paymentMethod =
    cleanExtractedOrderValue("paymentMethod", description.match(/payment type\s*:\s*([^\n]+)/i)?.[1]) ||
    cleanExtractedOrderValue("paymentMethod", legacyPaymentMatch?.[1]) ||
    cleanExtractedOrderValue(
      "paymentMethod",
      extractOrderLineValue(description, [
        "**pymt** :",
        "pymt :",
        "payment method ::",
        "**payment method** ::",
        "payment method:",
        "**payment method**:",
        "୨୧ payment method:",
        "payment ::",
        "**payment** ::",
        "payment:"
      ])
    ) ||
    cleanExtractedOrderValue(
      "paymentMethod",
      extractOrderLabelValue(description, ["pymt", "payment method", "payment"])
    ) ||
    PLAIN_TEXT_COPY.commands.order.states.notAvailable;
  const total =
    cleanExtractedOrderValue("total", legacyTotalMatch?.[1]) ||
    cleanExtractedOrderValue(
      "total",
      extractOrderLineValue(description, ["**total** :", "total :", "total.", "total ::", "**total** ::"])
    ) ||
    cleanExtractedOrderValue("total", extractOrderLabelValue(description, ["total"])) ||
    PLAIN_TEXT_COPY.commands.order.states.notAvailable;

  return { orderDetails, paymentMethod, total };
}

function extractOrderCardValues(message) {
  return extractOrderValuesFromText(collectOrderMessageText(message));
}

function mergeOrderCardValues(...candidates) {
  const merged = {
    orderDetails: PLAIN_TEXT_COPY.commands.order.states.notAvailable,
    paymentMethod: PLAIN_TEXT_COPY.commands.order.states.notAvailable,
    total: PLAIN_TEXT_COPY.commands.order.states.notAvailable
  };

  for (const candidate of candidates) {
    if (!candidate) continue;

    if (!isMeaningfulOrderValue(merged.orderDetails) && isMeaningfulOrderValue(candidate.orderDetails)) {
      merged.orderDetails = sanitizeOrderFieldValue(candidate.orderDetails);
    }

    if (!isMeaningfulOrderValue(merged.paymentMethod) && isMeaningfulOrderValue(candidate.paymentMethod)) {
      merged.paymentMethod = sanitizeOrderFieldValue(candidate.paymentMethod);
    }

    if (!isMeaningfulOrderValue(merged.total) && isMeaningfulOrderValue(candidate.total)) {
      merged.total = sanitizeOrderFieldValue(candidate.total);
    }
  }

  return merged;
}

function looksLikeRelevantOrderHistoryText(text) {
  return /order receipt|order-list|payment method|order details|item name\/details|what item\(s\) are you ordering|pymt|total\s*:|total\./i.test(
    String(text || "")
  );
}

function scoreOrderHistoryCandidate(message, text, targetUserId, candidate) {
  let score = 0;
  if (message?.author?.bot) score += 4;
  if (targetUserId && message?.author?.id === targetUserId) score += 3;
  if (/order receipt|order confirmation/i.test(text)) score += 4;
  if (/order-list|item name\/details|what item\(s\) are you ordering/i.test(text)) score += 3;
  if (isMeaningfulOrderValue(candidate.orderDetails)) score += 2;
  if (isMeaningfulOrderValue(candidate.paymentMethod)) score += 2;
  if (isMeaningfulOrderValue(candidate.total)) score += 2;
  return score;
}

async function loadHistoricalOrderValues(ticketChannel, targetUserId) {
  if (!ticketChannel?.messages?.fetch) return null;

  const candidates = [];
  let before = null;
  let remaining = 150;

  while (remaining > 0) {
    const batch = await ticketChannel.messages
      .fetch({ limit: Math.min(100, remaining), before })
      .catch(() => null);
    if (!batch?.size) break;

    for (const message of batch.values()) {
      const text = collectOrderMessageText(message);
      if (!looksLikeRelevantOrderHistoryText(text)) continue;

      const candidate = extractOrderValuesFromText(text);
      if (
        !isMeaningfulOrderValue(candidate.orderDetails) &&
        !isMeaningfulOrderValue(candidate.paymentMethod) &&
        !isMeaningfulOrderValue(candidate.total)
      ) {
        continue;
      }

      candidates.push({
        values: candidate,
        score: scoreOrderHistoryCandidate(message, text, targetUserId, candidate),
        createdTimestamp: Number(message?.createdTimestamp || 0)
      });
    }

    const oldestMessage = batch.last();
    if (!oldestMessage?.id || batch.size < Math.min(100, remaining)) break;

    before = oldestMessage.id;
    remaining -= batch.size;
  }

  if (!candidates.length) return null;

  candidates.sort((left, right) => {
    if (right.score !== left.score) return right.score - left.score;
    return right.createdTimestamp - left.createdTimestamp;
  });

  return mergeOrderCardValues(...candidates.map((entry) => entry.values));
}

async function resolveOrderCardValues(message, { ticketChannel = null, targetUserId = null } = {}) {
  const parsedValues = extractOrderCardValues(message);
  const cache = getOrderCardValueCache(message?.client);
  const cachedValues = cache?.get?.(String(message?.id || "").trim()) || null;
  const queueEntry = ticketChannel
    ? await loadTicketQueueEntry(ticketChannel.id).catch(() => null)
    : null;
  const queueValues = queueEntry
    ? {
        orderDetails: queueEntry.orderItems,
        paymentMethod: queueEntry.paymentMethod,
        total: queueEntry.total
      }
    : null;
  const readilyAvailableValues = mergeOrderCardValues(parsedValues, cachedValues, queueValues);
  const needsHistoricalFallback =
    !isMeaningfulOrderValue(readilyAvailableValues.orderDetails) ||
    !isMeaningfulOrderValue(readilyAvailableValues.paymentMethod) ||
    !isMeaningfulOrderValue(readilyAvailableValues.total);
  const historicalValues =
    needsHistoricalFallback && ticketChannel ? await loadHistoricalOrderValues(ticketChannel, targetUserId) : null;

  const resolvedValues = mergeOrderCardValues(readilyAvailableValues, historicalValues);

  cacheOrderCardValues(message?.client, message?.id, resolvedValues);
  return resolvedValues;
}

async function buildFinishedReceiptEmbedFromTicket(
  ticketChannel,
  {
    targetUserId = null,
    fallbackOrderDetails = null,
    fallbackPaymentMethod = null,
    fallbackTotal = null
  } = {}
) {
  const mergedValues = await loadBestOrderValuesForTicket(ticketChannel, {
    targetUserId,
    fallbackOrderDetails,
    fallbackPaymentMethod,
    fallbackTotal
  });
  return buildFinishedReceiptUpdateEmbed(mergedValues);
}

async function loadBestOrderValuesForTicket(
  ticketChannel,
  {
    targetUserId = null,
    fallbackOrderDetails = null,
    fallbackPaymentMethod = null,
    fallbackTotal = null
  } = {}
) {
  const queueEntry = (await loadTicketQueueEntry(ticketChannel?.id).catch(() => null)) || null;
  const queueValues = queueEntry
    ? {
        orderDetails: queueEntry.orderItems,
        paymentMethod: queueEntry.paymentMethod,
        total: queueEntry.total
      }
    : null;
  const orderPanelValues = (await loadOrderPanelValues(ticketChannel, targetUserId).catch(() => null)) || null;
  const historicalValues = (await loadHistoricalOrderValues(ticketChannel, targetUserId).catch(() => null)) || {};
  const mergedValues = mergeOrderCardValues(queueValues, orderPanelValues, historicalValues, {
    orderDetails: fallbackOrderDetails,
    paymentMethod: fallbackPaymentMethod,
    total: fallbackTotal
  });
  return mergedValues;
}

function buildFinishedReceiptUpdateEmbed(orderCardValues) {
  const details = orderCardValues || {};
  const paymentMethod =
    sanitizeOrderFieldValue(details.paymentMethod) || PLAIN_TEXT_COPY.commands.order.states.notAvailable;
  const orderDetails =
    sanitizeOrderFieldValue(details.orderDetails) || PLAIN_TEXT_COPY.commands.order.states.notAvailable;
  const total = sanitizeOrderFieldValue(details.total) || PLAIN_TEXT_COPY.commands.order.states.notAvailable;

  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      EMBED_COPY.commands.order.finishedReceipt({ paymentMethod, orderDetails, total })
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildVouchReminderEmbed() {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.order.vouchReminder())
    .setFooter({ text: EMBED_COPY.shared.footers.default });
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

function getOrderStatusReactionIdentifier(stage) {
  if (!ORDER_STATUS_REACTION_KEYS.includes(stage)) return null;
  const emoji = resolveConfiguredComponentEmoji(
    PLAIN_TEXT_COPY.commands.order.selectOptionEmojis?.[stage]
  );
  if (!emoji) return null;
  return typeof emoji === "string" ? emoji : emoji.id;
}

function getOrderStatusReactionStage(reaction) {
  const reactionEmojiId = String(reaction?.emoji?.id || "").trim();
  const reactionEmojiName = String(reaction?.emoji?.name || "").trim();

  for (const stage of ORDER_STATUS_REACTION_KEYS) {
    const configuredEmoji = resolveConfiguredComponentEmoji(
      PLAIN_TEXT_COPY.commands.order.selectOptionEmojis?.[stage]
    );
    if (!configuredEmoji) continue;

    if (typeof configuredEmoji === "string") {
      if (reactionEmojiName === configuredEmoji) return stage;
      continue;
    }

    if (reactionEmojiId && reactionEmojiId === String(configuredEmoji.id || "")) {
      return stage;
    }
  }

  return null;
}

async function addOrderStatusReactions(message) {
  if (!message?.react) return false;

  let addedCount = 0;
  for (const stage of ORDER_STATUS_REACTION_KEYS) {
    const emojiIdentifier = getOrderStatusReactionIdentifier(stage);
    if (!emojiIdentifier) {
      console.warn(`[OrderReactions] No valid emoji is configured for the ${stage} queue status.`);
      continue;
    }

    const added = await message
      .react(emojiIdentifier)
      .then(() => true)
      .catch((error) => {
        console.warn(
          `[OrderReactions] Failed to add the ${stage} reaction to queue card ${message.id || "unknown"}:`,
          error?.message || error
        );
        return false;
      });
    if (added) addedCount += 1;
  }

  return addedCount === ORDER_STATUS_REACTION_KEYS.length;
}

function getOrderReactionKey(emoji) {
  const emojiId = String(emoji?.id || "").trim();
  if (emojiId) return `id:${emojiId}`;
  const emojiName = String(emoji?.name || emoji || "").trim();
  return emojiName ? `name:${emojiName}` : null;
}

function getConfiguredOrderReactionKeys() {
  return new Map(
    ORDER_STATUS_REACTION_KEYS.map((stage) => {
      const configuredEmoji = resolveConfiguredComponentEmoji(
        PLAIN_TEXT_COPY.commands.order.selectOptionEmojis?.[stage]
      );
      return [stage, getOrderReactionKey(configuredEmoji)];
    }).filter(([, reactionKey]) => Boolean(reactionKey))
  );
}

async function syncOrderStatusReactions(message) {
  if (!message?.react || !message?.reactions?.cache) return false;

  const desiredReactionKeys = getConfiguredOrderReactionKeys();
  const desiredKeySet = new Set(desiredReactionKeys.values());
  let changed = false;

  for (const reaction of message.reactions.cache.values()) {
    const reactionKey = getOrderReactionKey(reaction.emoji);
    if (!reaction.me || !reactionKey || desiredKeySet.has(reactionKey)) continue;

    const removed = await reaction
      .remove()
      .then(() => true)
      .catch(() => false);
    if (removed) changed = true;
  }

  for (const stage of ORDER_STATUS_REACTION_KEYS) {
    const desiredReactionKey = desiredReactionKeys.get(stage);
    const existingReaction = [...message.reactions.cache.values()].find(
      (reaction) => getOrderReactionKey(reaction.emoji) === desiredReactionKey && reaction.me
    );
    if (existingReaction) continue;

    const emojiIdentifier = getOrderStatusReactionIdentifier(stage);
    if (!emojiIdentifier) continue;
    const added = await message
      .react(emojiIdentifier)
      .then(() => true)
      .catch(() => false);
    if (added) changed = true;
  }

  return changed;
}

async function removeOrderStatusReactions(message) {
  if (!message?.reactions?.cache) return false;

  const configuredReactionKeys = new Set(getConfiguredOrderReactionKeys().values());
  let changed = false;
  for (const reaction of message.reactions.cache.values()) {
    const reactionKey = getOrderReactionKey(reaction.emoji);
    if (!reaction.me || !reactionKey || !configuredReactionKeys.has(reactionKey)) continue;

    const removed = await reaction
      .remove()
      .then(() => true)
      .catch(() => false);
    if (removed) changed = true;
  }

  return changed;
}

function normalizeQueueCardStatus(value, fallbackStatus = "") {
  const normalized = String(value || "").trim().toLowerCase();
  if (/finished|completed|done/.test(normalized)) return PLAIN_TEXT_COPY.commands.order.states.finished;
  if (/work\s*in\s*progress|in[_ -]?progress|started/.test(normalized)) return "work in progress";
  if (/noted|paid|waiting|pending/.test(normalized)) return PLAIN_TEXT_COPY.commands.order.states.noted;
  return String(value || fallbackStatus || PLAIN_TEXT_COPY.commands.order.states.noted).trim();
}

function getQueueCardStatusLabel(message, queueEntry = null) {
  const embed = message?.embeds?.[0];
  const footerText = String(embed?.footer?.text || "");
  const description = String(embed?.description || "");
  const displayedStatus =
    footerText.match(/status\s*:\s*([^\n\r]+)/i)?.[1] ||
    description.match(/status\s*:\s*([^\n\r]+)/i)?.[1] ||
    "";
  return normalizeQueueCardStatus(displayedStatus, queueEntry?.orderStatus);
}

function normalizeEmbedForComparison(embed) {
  const json = typeof embed?.toJSON === "function" ? embed.toJSON() : { ...(embed?.data || embed || {}) };
  if (json && typeof json === "object") delete json.type;
  return json;
}

function normalizeComponentsForComparison(components) {
  return (Array.isArray(components) ? components : []).map((component) =>
    typeof component?.toJSON === "function" ? component.toJSON() : component
  );
}

async function fetchExistingQueueCardMessages(channel) {
  const messagesById = new Map();

  if (channel?.messages?.fetchPins) {
    let before = null;
    for (let page = 0; page < 10; page += 1) {
      const result = await channel.messages
        .fetchPins({ limit: 50, ...(before ? { before } : {}), cache: true })
        .catch(() => null);
      if (!result?.items?.length) break;

      for (const item of result.items) {
        if (item?.message?.id) messagesById.set(item.message.id, item.message);
      }
      if (!result.hasMore) break;

      const oldestPinnedTimestamp = Math.min(
        ...result.items.map((item) => Number(item?.pinnedTimestamp || Date.now()))
      );
      before = new Date(Math.max(0, oldestPinnedTimestamp - 1));
    }
  }

  const recentMessages = await channel?.messages?.fetch?.({ limit: 100 }).catch(() => null);
  for (const message of recentMessages?.values?.() || []) {
    if (message?.id) messagesById.set(message.id, message);
  }

  return [...messagesById.values()];
}

async function syncExistingOrderCards(client) {
  const queueChannel =
    client?.channels?.cache?.get?.(ORDER_QUEUE_CHANNEL_ID) ||
    (await client?.channels?.fetch?.(ORDER_QUEUE_CHANNEL_ID).catch(() => null));
  if (!queueChannel?.isTextBased?.() || !queueChannel?.messages?.fetch) {
    return { scanned: 0, matched: 0, embedsUpdated: 0, controlsUpdated: 0, reactionsUpdated: 0 };
  }

  const candidates = await fetchExistingQueueCardMessages(queueChannel);
  const result = { scanned: candidates.length, matched: 0, embedsUpdated: 0, controlsUpdated: 0, reactionsUpdated: 0 };

  for (const candidate of candidates) {
    if (candidate?.author?.id !== client.user?.id || !candidate.embeds?.length) continue;

    const message = await queueChannel.messages.fetch(candidate.id, { force: true }).catch(() => candidate);
    const componentPayload = getOrderPayloadFromPanelMessage(message);
    const mentionPayload = extractOrderReactionPayload(message);
    const targetUserId = componentPayload?.targetUserId || mentionPayload.targetUserId;
    const ticketChannelId = componentPayload?.ticketChannelId || mentionPayload.ticketChannelId;
    if (!targetUserId || !ticketChannelId) continue;

    result.matched += 1;

    const ticketChannel =
      message.guild?.channels?.cache?.get?.(ticketChannelId) ||
      (await message.guild?.channels?.fetch?.(ticketChannelId).catch(() => null));
    if (!ticketChannel?.isTextBased?.()) continue;

    const queueEntry = await loadTicketQueueEntry(ticketChannelId).catch(() => null);
    const parsedCardValues = extractOrderCardValues(message);
    let orderDetails = isMeaningfulOrderValue(queueEntry?.orderItems)
      ? queueEntry.orderItems
      : parsedCardValues?.orderDetails;
    if (!isMeaningfulOrderValue(orderDetails)) {
      const resolvedValues = await resolveOrderCardValues(message, { ticketChannel, targetUserId }).catch(() => null);
      orderDetails = resolvedValues?.orderDetails;
    }
    if (!isMeaningfulOrderValue(orderDetails)) continue;

    const expectedEmbed = buildOrderEmbed({
      customerMention: `<@${targetUserId}>`,
      items: orderDetails,
      fastpass: extractOrderFastpassFromMessage(message),
      paymentMethod: queueEntry?.paymentMethod || parsedCardValues?.paymentMethod,
      ticketChannelMention: `<#${ticketChannelId}>`,
      statusLabel: getQueueCardStatusLabel(message, queueEntry)
    });
    const expectedComponents = buildOrderButtons(
      targetUserId,
      ticketChannelId,
      queueEntry?.managerUserId || componentPayload?.managerUserId || ""
    );
    const embedChanged = !isDeepStrictEqual(
      normalizeEmbedForComparison(message.embeds[0]),
      normalizeEmbedForComparison(expectedEmbed)
    );
    const controlsChanged = !isDeepStrictEqual(
      normalizeComponentsForComparison(message.components),
      normalizeComponentsForComparison(expectedComponents)
    );

    if (embedChanged || controlsChanged) {
      const edited = await message
        .edit({ embeds: [expectedEmbed], components: expectedComponents })
        .then(() => true)
        .catch((error) => {
          console.warn(`[OrderQueue] Failed to migrate queue card ${message.id}:`, error?.message || error);
          return false;
        });
      if (edited && embedChanged) result.embedsUpdated += 1;
      if (edited && controlsChanged) result.controlsUpdated += 1;
    }

    if (await removeOrderStatusReactions(message)) result.reactionsUpdated += 1;
  }

  if (result.embedsUpdated || result.controlsUpdated || result.reactionsUpdated) {
    console.log(
      `[OrderQueue] Migrated ${result.matched} existing card(s): ${result.embedsUpdated} embed update(s), ${result.controlsUpdated} button update(s), ${result.reactionsUpdated} reaction removal(s).`
    );
  }

  return result;
}

function applyOrderButtonEmoji(button, rawEmoji, includeEmoji = true) {
  if (!includeEmoji) return button;

  const emoji = resolveConfiguredComponentEmoji(rawEmoji);

  console.log({
    rawEmoji,
    resolvedEmoji: emoji
  });

  if (emoji) {
    button.setEmoji(emoji);
  }

  return button;
}

function isInvalidComponentEmojiError(error) {
  const errorCode = Number(error?.code || error?.rawError?.code || 0);
  const errorText = JSON.stringify(error?.rawError?.errors || {});
  return errorCode === 50035 && /COMPONENT_INVALID_EMOJI|emoji/i.test(errorText);
}

async function sendOrderMessageWithButtonFallback(channel, buildPayload, contextLabel) {
  const primaryPayload = buildPayload(true);

  const util = require("node:util");

  console.log("=== Payload Components ===");
  console.log(util.inspect(primaryPayload.components, {
    depth: null,
    colors: true
  }));

  try {
    return await channel.send(primaryPayload);
  } catch (error) {
    const invalidFormBody = Number(error?.code || error?.rawError?.code || 0) === 50035;
    const hasComponents =
      Array.isArray(primaryPayload?.components) &&
      primaryPayload.components.length > 0;

    if (!invalidFormBody || !hasComponents) {
      throw error;
    }

    console.warn(
      `[OrderButtons] Failed to send ${contextLabel} with configured button payload${
        isInvalidComponentEmojiError(error) ? " (invalid emoji)" : ""
      }:`
    );

    console.log(util.inspect(error.rawError, {
      depth: null,
      colors: true
    }));
  }

  return channel.send(buildPayload(false));
}

async function deleteOrderPinNotification(orderCardMessage) {
  const channel = orderCardMessage?.channel;
  const orderCardMessageId = String(orderCardMessage?.id || "").trim();
  if (!channel?.messages || !orderCardMessageId) return false;

  const isMatchingPinNotification = (message) =>
    message?.type === MessageType.ChannelPinnedMessage &&
    String(message?.reference?.messageId || "") === orderCardMessageId;

  let pinNotification = channel.messages.cache?.find?.(isMatchingPinNotification) || null;
  if (!pinNotification) {
    const recentMessages = await channel.messages
      .fetch({ after: orderCardMessageId, limit: 10 })
      .catch(() => null);
    pinNotification = recentMessages?.find?.(isMatchingPinNotification) || null;
  }

  if (!pinNotification?.delete) return false;
  return pinNotification
    .delete()
    .then(() => true)
    .catch((error) => {
      console.warn(
        `[OrderPanel] Failed to delete pin notification ${pinNotification.id}:`,
        error?.message || error
      );
      return false;
    });
}

function parseOrderButtonPayload(customId, prefix) {
  if (!String(customId || "").startsWith(prefix)) return null;
  const payload = String(customId).slice(prefix.length);
  const [action = "", targetUserId = "", ticketChannelId = "", managerUserId = ""] = payload.split(":");
  return {
    action: String(action || "").trim().toLowerCase(),
    targetUserId: String(targetUserId || "").trim(),
    ticketChannelId: String(ticketChannelId || "").trim(),
    managerUserId: String(managerUserId || "").trim()
  };
}

function getOrderPayloadFromPanelMessage(message) {
  const rows = Array.isArray(message?.components) ? message.components : [];
  for (const row of rows) {
    for (const component of row.components || []) {
      const customId = String(component?.customId || "");
      if (customId.startsWith(ORDER_UPDATE_BUTTON_PREFIX)) {
        const payload = parseOrderButtonPayload(customId, ORDER_UPDATE_BUTTON_PREFIX);
        if (payload?.targetUserId && payload?.ticketChannelId) {
          return payload;
        }
      }

      if (!Array.isArray(component?.options)) continue;
      for (const option of component.options) {
        const optionValue = String(option?.value || "");
        if (!optionValue.startsWith(ORDER_UPDATE_BUTTON_PREFIX)) continue;
        const payload = parseOrderButtonPayload(optionValue, ORDER_UPDATE_BUTTON_PREFIX);
        if (payload?.targetUserId && payload?.ticketChannelId) {
          return payload;
        }
      }
    }
  }

  return null;
}

async function fetchRecentMessages(channel, maxMessages = 220) {
  if (!channel?.messages?.fetch) return [];

  const results = [];
  let before = null;

  while (results.length < maxMessages) {
    const remaining = maxMessages - results.length;
    const batch = await channel.messages.fetch({ limit: Math.min(100, remaining), before }).catch(() => null);
    if (!batch?.size) break;

    results.push(...batch.values());
    if (batch.size < 100) break;
    before = batch.lastKey();
  }

  return results;
}

async function loadOrderPanelValues(ticketChannel, targetUserId = null) {
  const guild = ticketChannel?.guild;
  const ticketChannelId = String(ticketChannel?.id || "").trim();
  const ownerUserId = String(targetUserId || "").trim();
  if (!guild || !ticketChannelId) return null;

  const orderPanelChannels = (
    await Promise.all(
      ORDER_PANEL_READ_CHANNEL_IDS.map(async (channelId) =>
        guild.channels.cache.get(channelId) ||
        (await guild.channels.fetch(channelId).catch(() => null))
      )
    )
  ).filter((channel) => channel?.isTextBased?.());
  if (!orderPanelChannels.length) return null;

  const recentMessages = (
    await Promise.all(orderPanelChannels.map((channel) => fetchRecentMessages(channel, 220)))
  ).flat();
  if (!recentMessages.length) return null;

  const candidates = [];
  for (const message of recentMessages) {
    const payload = getOrderPayloadFromPanelMessage(message);
    if (!payload?.ticketChannelId || payload.ticketChannelId !== ticketChannelId) continue;
    if (ownerUserId && payload.targetUserId && payload.targetUserId !== ownerUserId) continue;

    const values = await resolveOrderCardValues(message, { ticketChannel, targetUserId }).catch(() => null);
    if (
      !isMeaningfulOrderValue(values?.orderDetails) &&
      !isMeaningfulOrderValue(values?.paymentMethod) &&
      !isMeaningfulOrderValue(values?.total)
    ) {
      continue;
    }

    candidates.push({
      values,
      createdTimestamp: Number(message?.createdTimestamp || 0)
    });
  }

  if (!candidates.length) return null;

  candidates.sort((left, right) => right.createdTimestamp - left.createdTimestamp);
  return candidates[0]?.values || null;
}

function getOrderStageDisplayName(stage) {
  return PLAIN_TEXT_COPY.commands.order.stageDisplay(stage);
}

function getOrderStatusLabelFromStage(stage) {
  return PLAIN_TEXT_COPY.commands.order.statusFromStage(stage);
}

function extractOrderFastpassFromMessage(message) {
  const text = collectOrderMessageText(message);
  const match = text.match(/(?:fastpass(?:\*\*)?|order priority)\s*(?::|—|-)\s*(yes|no)\b/i);
  return String(match?.[1] || "no").trim().toLowerCase();
}

async function refreshOrderPanelEmbed({
  message,
  targetUserId,
  ticketChannel,
  ticketChannelMention,
  orderNumber,
  ordersAhead,
  statusLabel
}) {
  if (!message?.edit || !targetUserId) return;

  const cardValues = await resolveOrderCardValues(message, { ticketChannel, targetUserId });
  const refreshedEmbed = buildOrderEmbed({
    customerMention: `<@${targetUserId}>`,
    items: cardValues.orderDetails,
    fastpass: extractOrderFastpassFromMessage(message),
    paymentMethod: cardValues.paymentMethod,
    total: cardValues.total,
    ticketChannelMention: ticketChannelMention || "Unknown",
    orderNumber,
    ordersAhead,
    statusLabel
  });

  await message.edit({ embeds: [refreshedEmbed] }).catch(() => null);
}

function buildOrderButtons(customerUserId, ticketChannelId, managerUserId, { includeEmoji = true } = {}) {
  const targetId = String(customerUserId || "").trim();
  const targetTicketId = String(ticketChannelId || "").trim();
  const targetManagerId = String(managerUserId || "").trim();

  const buildManagedButtonId = (baseId) => {
    if (!targetId || !targetTicketId) return baseId;
    return targetManagerId
      ? `${baseId}:${targetId}:${targetTicketId}:${targetManagerId}`
      : `${baseId}:${targetId}:${targetTicketId}`;
  };

  const buttonConfigs = [
    {
      key: "paid",
      fallbackLabel: "noted",
      customId: buildManagedButtonId(ORDER_BUTTON_PAID)
    },
    {
      key: "started",
      fallbackLabel: "work in progress",
      customId: buildManagedButtonId(ORDER_BUTTON_STARTED)
    },
    {
      key: "finished",
      fallbackLabel: "finished",
      customId: buildManagedButtonId(ORDER_BUTTON_FINISHED)
    }
  ];

  const buttons = buttonConfigs.map((config) => {
    const button = new ButtonBuilder()
      .setCustomId(config.customId)
      .setStyle(ButtonStyle.Secondary);
    const emoji = includeEmoji
      ? resolveConfiguredComponentEmoji(PLAIN_TEXT_COPY.commands.order.selectOptionEmojis?.[config.key])
      : null;
    button.setLabel(PLAIN_TEXT_COPY.commands.order.buttons?.[config.key] || config.fallbackLabel);
    if (emoji) button.setEmoji(emoji);
    return button;
  });

  return [new ActionRowBuilder().addComponents(...buttons)];
}

function buildOrderWaitlistButtons(customerUserId, ticketChannelId, { includeEmoji = true } = {}) {
  const targetId = String(customerUserId || "").trim();
  const targetTicketId = String(ticketChannelId || "").trim();
  if (!targetId || !targetTicketId) return [];

  return [
    new ActionRowBuilder().addComponents(
      applyOrderButtonEmoji(
        new ButtonBuilder()
          .setCustomId(`${ORDER_BUTTON_WAITLIST}:${targetId}:${targetTicketId}`)
          .setLabel(PLAIN_TEXT_COPY.commands.order.buttons.waitlist)
          .setStyle(ButtonStyle.Secondary),
        PLAIN_TEXT_COPY.commands.order.buttonEmoji,
        includeEmoji
      )
    )
  ];
}

function buildFinishedActionButtons(customerUserId, { includeEmoji = true } = {}) {
  const targetId = String(customerUserId || "").trim();
  if (!targetId) return [];

  return [
    new ActionRowBuilder().addComponents(
      applyOrderButtonEmoji(
        new ButtonBuilder()
          .setCustomId(`${ORDER_BUTTON_VOUCH}:${targetId}`)
          .setLabel(PLAIN_TEXT_COPY.commands.order.buttons.vouch)
          .setStyle(ButtonStyle.Secondary),
        PLAIN_TEXT_COPY.commands.order.receiptButtonEmoji || PLAIN_TEXT_COPY.commands.order.buttonEmoji,
        includeEmoji
      )
    )
  ];
}

function buildOrderUpdateEmbed(stage) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.order.update(stage))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function collectAllowedOrderManagerUserIds(interaction, updatePayload) {
  const allowedUserIds = new Set();

  const payloadManagerUserId = String(updatePayload?.managerUserId || "").trim();
  if (payloadManagerUserId) {
    allowedUserIds.add(payloadManagerUserId);
  }

  const interactionMetadataUserId = String(
    interaction?.message?.interactionMetadata?.user?.id ||
      interaction?.message?.interaction?.user?.id ||
      interaction?.message?.interactionMetadata?.authorizingUserIntegrationOwners?.[0] ||
      ""
  ).trim();
  if (interactionMetadataUserId) {
    allowedUserIds.add(interactionMetadataUserId);
  }

  return allowedUserIds;
}

async function handleOrderButton(interaction) {
  const customId = String(interaction.customId || "");
  const selectedValue =
    typeof interaction.isStringSelectMenu === "function" && interaction.isStringSelectMenu()
      ? String(interaction.values?.[0] || "")
      : "";
  const updatePayload = parseOrderButtonPayload(
    selectedValue || customId,
    ORDER_UPDATE_BUTTON_PREFIX
  );
  const actionPayload = parseOrderButtonPayload(customId, ORDER_ACTION_BUTTON_PREFIX);
  const isOrderStatusSelect =
    typeof interaction.isStringSelectMenu === "function" &&
    interaction.isStringSelectMenu() &&
    customId === ORDER_STATUS_SELECT_ID;
  if ((!updatePayload && !actionPayload) || (!actionPayload && !isOrderStatusSelect && !updatePayload)) {
    return false;
  }

  if (!interaction.inGuild()) {
    await safeInteractionReply(interaction, {
      embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.buttonInGuildOnly)],
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  if (actionPayload) {
    if (!actionPayload.targetUserId || interaction.user.id !== actionPayload.targetUserId) {
      await safeInteractionReply(interaction, {
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.customerOnly)],
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (actionPayload.action === "vouch") {
      await safeInteractionReply(interaction, { embeds: [buildVouchReminderEmbed()] });
      return true;
    }

    if (actionPayload.action === "waitlist") {
      const acknowledged = await safeInteractionDeferReply(interaction, { flags: MessageFlags.Ephemeral });
      if (!acknowledged) return true;

      const ticketChannelId = actionPayload.ticketChannelId;
      if (!ticketChannelId) {
        await safeInteractionReply(interaction, {
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.waitlistMissingTicketChannel)],
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      const ticketChannel =
        interaction.guild.channels.cache.get(ticketChannelId) ||
        (await interaction.guild.channels.fetch(ticketChannelId).catch(() => null));
      if (!ticketChannel?.isTextBased()) {
        await safeInteractionReply(interaction, {
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.waitlistInvalidTicketChannel)],
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      const queueSnapshot = await getOrderQueueSnapshot(interaction.guildId, ticketChannel);
      const queueEmbed = buildOrderCurrentQueueEmbed(queueSnapshot.orderNumber, queueSnapshot.ordersAhead);
      await ticketChannel.send({ embeds: [queueEmbed] }).catch(() => null);

      await safeInteractionReply(interaction, {
        content: PLAIN_TEXT_COPY.commands.order.queuePosted(ticketChannel),
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    await safeInteractionReply(interaction, {
      embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.unknownActionButton)],
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const member = interaction.member;
  const hasDiscordAdminPermission =
    Boolean(interaction.memberPermissions?.has?.(PermissionFlagsBits.Administrator)) ||
    Boolean(member?.permissions?.has?.(PermissionFlagsBits.Administrator));
  const hasRole =
    ORDER_CONTROL_ROLE_IDS.some((roleId) => Boolean(member?.roles?.cache?.has?.(roleId))) ||
    (Array.isArray(member?.roles) && ORDER_CONTROL_ROLE_IDS.some((roleId) => member.roles.includes(roleId))) ||
    hasDiscordAdminPermission;
  if (!hasRole) {
    await safeInteractionReply(interaction, {
      embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.missingControlRole(ORDER_CONTROL_ROLE_IDS.map((roleId) => `<@&${roleId}>`).join(", ")))],
      flags: MessageFlags.Ephemeral,
      allowedMentions: { roles: ORDER_CONTROL_ROLE_IDS }
    });
    return true;
  }

  const allowedManagerUserIds = collectAllowedOrderManagerUserIds(interaction, updatePayload);
  const hasAdminRole =
    memberHasAdminRole(member) ||
    hasDiscordAdminPermission;
  if (
    allowedManagerUserIds.size > 0 &&
    !allowedManagerUserIds.has(interaction.user.id) &&
    !hasAdminRole
  ) {
    await safeInteractionReply(interaction, {
      embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.cardManagerOnly)],
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const stage = updatePayload.action;
  const targetUserId = updatePayload.targetUserId;
  const ticketChannelId = updatePayload.ticketChannelId;

  if (!ticketChannelId) {
    await safeInteractionReply(interaction, {
      embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.updateMissingTicketChannel)],
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const ticketChannel =
    interaction.guild.channels.cache.get(ticketChannelId) ||
    (await interaction.guild.channels.fetch(ticketChannelId).catch(() => null));

  if (!ticketChannel?.isTextBased()) {
    await safeInteractionReply(interaction, {
      embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.updateInvalidTicketChannel)],
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const acknowledged = await safeInteractionDeferReply(interaction, { flags: MessageFlags.Ephemeral });
  if (!acknowledged) return true;

  const customerMention = targetUserId ? `<@${targetUserId}>` : null;
  const mentionPayload = customerMention
    ? {
        content: customerMention,
        allowedMentions: { users: [targetUserId], roles: [], repliedUser: false }
      }
    : {};

  if (stage === "finished") {
    const existingQueueEntry = await loadTicketQueueEntry(ticketChannel.id).catch(() => null);
    const completedOrderValues = await resolveOrderCardValues(interaction.message, {
      ticketChannel,
      targetUserId
    }).catch(() => null);
    const completedOrderItems = isMeaningfulOrderValue(completedOrderValues?.orderDetails)
      ? String(completedOrderValues.orderDetails).trim()
      : null;
    const ticketFlow = interaction.client.ticketFlowByChannel?.get?.(ticketChannel.id) || null;
    const selectedForm =
      String(ticketFlow?.selectedForm || existingQueueEntry?.selectedForm || "").trim().toLowerCase() || null;

    const completedQueueSave = completedOrderItems
      ? await upsertTicketQueueEntry({
          guildId: interaction.guildId,
          channelId: ticketChannel.id,
          ownerId: targetUserId || existingQueueEntry?.ownerId,
          orderItems: completedOrderItems,
          paymentMethod: isMeaningfulOrderValue(completedOrderValues?.paymentMethod)
            ? String(completedOrderValues.paymentMethod).trim()
            : existingQueueEntry?.paymentMethod,
          total: isMeaningfulOrderValue(completedOrderValues?.total)
            ? String(completedOrderValues.total).trim()
            : existingQueueEntry?.total,
          selectedForm,
          managerUserId:
            existingQueueEntry?.managerUserId || updatePayload.managerUserId || interaction.user.id,
          managerTag: existingQueueEntry?.managerTag || interaction.user.tag,
          orderStatus: "completed",
          isStartedQueueEntry: true,
          queuedAtMs: existingQueueEntry?.queuedAtMs || undefined
        }).catch(() => ({ ok: false }))
      : { ok: false };
    const completedQueueSaved = Boolean(completedQueueSave?.ok);

    if (!completedQueueSaved) {
      console.warn(
        `[OrderQueue] Kept finished order card ${interaction.message?.id || "unknown"} because its order data could not be saved (ticket: ${ticketChannel.id}).`
      );
    }

    const finishedEmbed = buildOrderUpdateEmbed(stage);
    const sent = await sendOrderMessageWithButtonFallback(
      ticketChannel,
      (includeEmoji) => ({
        ...mentionPayload,
        embeds: [finishedEmbed],
        components: buildFinishedActionButtons(targetUserId, { includeEmoji })
      }),
      "finished receipt"
    );

    if (typeof interaction.client.registerInteractiveMessage === "function") {
      interaction.client.registerInteractiveMessage(sent);
    }

    if (!completedQueueSaved) {
      await setTicketQueueOrderStatus(interaction.guildId, ticketChannel.id, "completed").catch(() => false);
    }

    const deletedOrderCard = completedQueueSaved
      ? await interaction.message
          .delete()
          .then(() => true)
          .catch((error) => {
            console.warn(
              `[OrderPanel] Failed to delete finished order card ${interaction.message?.id || "unknown"}:`,
              error?.message || error
            );
            return false;
          })
      : false;
    if (deletedOrderCard) {
      interaction.client.interactiveMessages?.delete?.(interaction.message.id);
      getOrderCardValueCache(interaction.client)?.delete?.(interaction.message.id);
    }

    await safeInteractionReply(interaction, {
      content: PLAIN_TEXT_COPY.commands.order.updateSent(
        getOrderStageDisplayName(stage),
        ticketChannel,
        completedQueueSaved ? "" : PLAIN_TEXT_COPY.commands.order.finishedQueueWarning
      ),
      flags: MessageFlags.Ephemeral
    });

    await refreshTicketStatusPanel(interaction.client, interaction.guildId).catch(() => null);

    return true;
  }

  let startedQueueWriteFailed = false;
  if (stage === "started") {
    const ticketFlow = interaction.client.ticketFlowByChannel?.get?.(ticketChannel.id) || null;
    const selectedForm = String(ticketFlow?.selectedForm || "").trim().toLowerCase() || null;
    const orderCardValues = await resolveOrderCardValues(interaction.message, {
      ticketChannel,
      targetUserId
    });
    const orderItems = String(orderCardValues?.orderDetails || "").trim() || null;

    const upsertResult = await upsertTicketQueueEntry({
      guildId: interaction.guildId,
      channelId: ticketChannel.id,
      ownerId: targetUserId,
      orderItems,
      paymentMethod: String(orderCardValues?.paymentMethod || "").trim() || null,
      total: String(orderCardValues?.total || "").trim() || null,
      selectedForm,
      managerUserId: updatePayload.managerUserId || interaction.user.id,
      managerTag: interaction.user.tag,
      orderStatus: "in_progress",
      isStartedQueueEntry: true
    }).catch(() => ({ ok: false, inserted: false }));

    if (!upsertResult?.ok) {
      startedQueueWriteFailed = true;
      const writeErrorCode = String(upsertResult?.errorCode || "").trim();
      const writeErrorName = String(upsertResult?.errorName || "").trim();
      const writeErrorMessage = String(upsertResult?.errorMessage || "").trim();
      const writeErrorSuffix = [writeErrorCode ? `code=${writeErrorCode}` : null, writeErrorName, writeErrorMessage]
        .filter(Boolean)
        .join(" | ");
      console.warn(
        `[OrderQueue] Failed to persist started queue entry (guild: ${interaction.guildId}, channel: ${ticketChannel.id}, owner: ${targetUserId})${writeErrorSuffix ? `: ${writeErrorSuffix}` : ""}`
      );
    }
  }

  const queueSnapshot = await getOrderQueueSnapshot(interaction.guildId, ticketChannel);
  await refreshOrderPanelEmbed({
    message: interaction.message,
    targetUserId,
    ticketChannel,
    ticketChannelMention: `${ticketChannel}`,
    orderNumber: queueSnapshot.orderNumber,
    ordersAhead: queueSnapshot.ordersAhead,
    statusLabel: getOrderStatusLabelFromStage(stage)
  });

  const updateEmbed = buildOrderUpdateEmbed(stage);
  const updateMessagePayload = {
    ...mentionPayload,
    embeds: [updateEmbed]
  };

  await ticketChannel.send(updateMessagePayload);
  const stageDisplay = getOrderStageDisplayName(stage);
  const startedWriteWarning =
    stage === "started" && startedQueueWriteFailed
      ? PLAIN_TEXT_COPY.commands.order.startedQueueWarning
      : "";
  await safeInteractionReply(interaction, {
    content: PLAIN_TEXT_COPY.commands.order.updateSent(stageDisplay, ticketChannel, startedWriteWarning),
    flags: MessageFlags.Ephemeral
  });

  if (stage === "started") {
    await refreshTicketStatusPanel(interaction.client, interaction.guildId).catch(() => null);
  }

  return true;
}

function extractOrderReactionPayload(message) {
  const messageText = collectOrderMessageText(message);
  const targetUserId = messageText.match(/<@!?(\d{17,20})>/)?.[1] || "";
  const ticketChannelId = messageText.match(/<#(\d{17,20})>/)?.[1] || "";
  return { targetUserId, ticketChannelId };
}

function createOrderReactionInteraction({ message, user, member, stage, targetUserId, ticketChannelId, managerUserId }) {
  return {
    customId: `${ORDER_UPDATE_BUTTON_PREFIX}${stage}:${targetUserId}:${ticketChannelId}:${managerUserId}`,
    user,
    member,
    memberPermissions: member?.permissions || null,
    guild: message.guild,
    guildId: message.guildId,
    client: message.client,
    channel: message.channel,
    message,
    deferred: false,
    replied: false,
    isStringSelectMenu: () => false,
    inGuild: () => Boolean(message.guild),
    isRepliable: () => true,
    async deferReply() {
      this.deferred = true;
    },
    async editReply() {},
    async reply() {
      this.replied = true;
    },
    async followUp() {}
  };
}

async function handleOrderReaction(reaction, user) {
  if (!reaction || !user || user.bot) return false;

  if (reaction.partial) {
    reaction = await reaction.fetch().catch(() => null);
  }
  if (!reaction) return false;

  let message = reaction.message;
  if (message?.partial) {
    message = await message.fetch().catch(() => null);
  }
  if (!message || String(message.channelId || "") !== ORDER_QUEUE_CHANNEL_ID) return false;
  if (!message.guild || message.author?.id !== message.client?.user?.id) return false;

  const stage = getOrderStatusReactionStage(reaction);
  if (!stage) return false;

  try {
    const extractedPayload = extractOrderReactionPayload(message);
    if (!extractedPayload.ticketChannelId) {
      console.warn(`[OrderReactions] Queue card ${message.id} has no ticket channel reference.`);
      return true;
    }

    const queueEntry = await loadTicketQueueEntry(extractedPayload.ticketChannelId).catch(() => null);
    const targetUserId = String(queueEntry?.ownerId || extractedPayload.targetUserId || "").trim();
    const managerUserId = String(queueEntry?.managerUserId || "").trim();
    if (!targetUserId) {
      console.warn(`[OrderReactions] Queue card ${message.id} has no saved customer.`);
      return true;
    }

    const member =
      message.guild.members.cache.get(user.id) ||
      (await message.guild.members.fetch(user.id).catch(() => null));
    if (!member) return true;

    const hasDiscordAdminPermission = Boolean(member.permissions?.has?.(PermissionFlagsBits.Administrator));
    const hasAdminRole = memberHasAdminRole(member) || hasDiscordAdminPermission;
    if (!managerUserId && !hasAdminRole) {
      console.warn(
        `[OrderReactions] Queue card ${message.id} has no saved queue maker; only an admin can update it.`
      );
      return true;
    }

    const reactionInteraction = createOrderReactionInteraction({
      message,
      user,
      member,
      stage,
      targetUserId,
      ticketChannelId: extractedPayload.ticketChannelId,
      managerUserId
    });
    await handleOrderButton(reactionInteraction);
    return true;
  } finally {
    await reaction.users?.remove?.(user.id).catch(() => null);
  }
}

module.exports = {
  ORDER_UPDATE_BUTTON_PREFIX,
  ORDER_ACTION_BUTTON_PREFIX,
  ORDER_BUTTON_PAID,
  ORDER_BUTTON_STARTED,
  ORDER_BUTTON_FINISHED,
  ORDER_BUTTON_VOUCH,
  ORDER_BUTTON_WAITLIST,
  buildFinishedReceiptEmbedFromTicket,
  loadBestOrderValuesForTicket,
  buildVouchReminderEmbed,
  handleOrderButton,
  handleOrderReaction,
  addOrderStatusReactions,
  getOrderStatusReactionStage,
  syncExistingOrderCards,
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.order.name)
    .setDescription(COMMAND_META.order.description)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.order.options.customer.name)
        .setDescription(COMMAND_META.order.options.customer.description)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.order.options.items.name)
        .setDescription(COMMAND_META.order.options.items.description)
        .setRequired(true)
        .setMaxLength(200)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.order.options.fastpass.name)
        .setDescription(COMMAND_META.order.options.fastpass.description)
        .setRequired(true)
        .addChoices(
          { name: "yes", value: "yes" },
          { name: "no", value: "no" }
        )
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.order.options.payment.name)
        .setDescription(COMMAND_META.order.options.payment.description)
        .setRequired(true)
        .setMaxLength(200)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.order.options.total.name)
        .setDescription(COMMAND_META.order.options.total.description)
        .setRequired(true)
        .setMaxLength(80)
    )
    .addChannelOption((option) =>
      option
        .setName(COMMAND_META.order.options.ticketChannel.name)
        .setDescription(COMMAND_META.order.options.ticketChannel.description)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.buttonInGuildOnly)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.channelId !== ORDER_COMMAND_CHANNEL_ID) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.commandChannelOnly(ORDER_COMMAND_CHANNEL_ID))],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const customer = interaction.options.getUser("customer", true);
    const items = interaction.options.getString("items", true).trim();
    const fastpass = interaction.options.getString("fastpass", true).trim().toLowerCase();
    const payment = interaction.options.getString("payment", true).trim();
    const total = interaction.options.getString("total", true).trim();
    const ticketChannel = interaction.options.getChannel("ticket_channel", true);

    const invalidFields = [
      !hasMeaningfulText(items, { minimumAlphanumericCharacters: 2 }) ? "items" : null,
      !hasMeaningfulText(payment) ? "payment" : null,
      !hasMeaningfulText(total) ? "total" : null
    ].filter(Boolean);
    if (invalidFields.length) {
      await interaction.editReply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.invalidOrderFields(invalidFields))]
      });
      return;
    }
    const orderPanelChannel =
      interaction.guild.channels.cache.get(ORDER_QUEUE_CHANNEL_ID) ||
      (await interaction.guild.channels.fetch(ORDER_QUEUE_CHANNEL_ID).catch(() => null));

    if (!ticketChannel?.isTextBased()) {
      await interaction.editReply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.invalidTicketChannel)]
      });
      return;
    }

    if (!orderPanelChannel?.isTextBased()) {
      await interaction.editReply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.order.missingPanelChannel(ORDER_QUEUE_CHANNEL_ID))]
      });
      return;
    }

    const orderEmbed = buildOrderEmbed({
      customerMention: `<@${customer.id}>`,
      items,
      fastpass,
      paymentMethod: payment,
      ticketChannelMention: `${ticketChannel}`,
      statusLabel: PLAIN_TEXT_COPY.commands.order.states.noted
    });

    const orderCardMessage = await sendOrderMessageWithButtonFallback(
      orderPanelChannel,
      (includeEmoji) => ({
        embeds: [orderEmbed],
        components: buildOrderButtons(customer.id, ticketChannel.id, interaction.user.id, { includeEmoji }),
        allowedMentions: { users: [customer.id], roles: [] }
      }),
      "queue card"
    );

    if (typeof interaction.client.registerInteractiveMessage === "function") {
      interaction.client.registerInteractiveMessage(orderCardMessage);
    }

    cacheOrderCardValues(interaction.client, orderCardMessage.id, {
      orderDetails: items,
      paymentMethod: payment,
      total
    });

    const ticketFlow = interaction.client.ticketFlowByChannel?.get?.(ticketChannel.id) || null;
    const selectedForm = String(ticketFlow?.selectedForm || "").trim().toLowerCase() || null;
    const savedOrder = await upsertTicketQueueEntry({
      guildId: interaction.guildId,
      channelId: ticketChannel.id,
      ownerId: customer.id,
      orderItems: items,
      paymentMethod: payment,
      total,
      selectedForm,
      managerUserId: interaction.user.id,
      managerTag: interaction.user.tag,
      orderStatus: "waiting",
      isStartedQueueEntry: false
    }).catch(() => ({ ok: false }));

    const pinned = await orderCardMessage
      .pin(`Order card created by ${interaction.user.tag}`)
      .then(async () => {
        await deleteOrderPinNotification(orderCardMessage);
        return true;
      })
      .catch((error) => {
        console.warn(
          `[OrderPanel] Failed to pin order card ${orderCardMessage.id}:`,
          error?.message || error
        );
        return false;
      });

    await interaction.editReply({
      content: PLAIN_TEXT_COPY.commands.order.orderSent(orderPanelChannel, ticketChannel, {
        pinned,
        saved: Boolean(savedOrder?.ok)
      })
    });
  }
};
