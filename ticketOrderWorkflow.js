const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags
} = require("discord.js");
const { PAYMENT_METHOD_CONFIG } = require("../constants/paymentEmbeds");
const { TICKET_ORDER_FLOW_COPY, EDITABLE_TICKET_ORDER_FLOW_TEXT } = require("../constants/ticketOrderFlowContent");
const {
  UGC_SERVICES_FORM_TEXT,
  COMS_SERVICE_LAYOUTS,
  DISCORD_SERVICES_FORM_TEXT,
  DISCORD_SERVICE_LAYOUTS,
  SUPPORT_SERVICE_LAYOUTS,
  GOODIES_SUPPORT_FORM_TEXT,
  UGC_FORM_TEXT
} = require("../constants/editableContent");
const { memberHasAdminRole } = require("./adminRole");
const { refreshTicketStatusPanel } = require("./ticketStatusPanel");
const { hasMeaningfulText } = require("./contentValidation");
const { getConfiguredCreatorIdentities } = require("../config/creators");
const { SERVER_CONFIG } = require("../config/server");

const THEME_COLOR = 0xffedfa;
const STAFF_ROLE_IDS = SERVER_CONFIG.roles.ticketControl;
const OWNER_ROLE_ID = SERVER_CONFIG.roles.ownerAccess[0] || SERVER_CONFIG.roles.admin;
const ALERT_ROLE_ID = SERVER_CONFIG.roles.ticketAlertIds[0] || OWNER_ROLE_ID;
const VERIFIED_CREATOR_ROLE_ID = SERVER_CONFIG.roles.verifiedCreator;
const CLAIMED_TOPIC_REGEX = /\bclaimed:(\d{17,20})\b/i;
const CLAIM_MESSAGE_REGEX = /^Ticket claimed by <@!?(\d{17,20})>\.?$/i;

const BUTTON_IDS = {
  format: "ticketorder:format",
  promptDone: "ticketorder:prompt_done",
  addMore: "ticketorder:add_more",
  summaryDone: "ticketorder:summary_done",
  reviewAccept: "ticketorder:review_accept",
  reviewDeny: "ticketorder:review_deny",
  denyRedo: "ticketorder:deny_redo",
  denyWait: "ticketorder:deny_wait",
  paid: "ticketorder:paid",
  confirm: "ticketorder:confirm"
};
const PAYMENT_SELECT_ID = "ticketorder:payment_select";
const PAYMENT_METHOD_DISPLAY_ORDER = ["cashapp", "robux", "paypal", "apple_pay", "giftcards", "trade"];
const REQUIRED_CREATOR_PAYMENT_METHODS = Object.freeze({
  creator_a: Object.freeze(["cashapp", "robux", "paypal", "apple_pay", "giftcards", "trade"]),
  creator_b: Object.freeze(["cashapp", "robux", "paypal", "apple_pay", "giftcards"])
});
const MODAL_IDS = {
  denyReason: "ticketorder:deny_reason_modal"
};
const MODAL_FIELD_IDS = {
  denyReason: "ticketorder:deny_reason"
};
const REVIEW_FORM_CONFIG = Object.freeze({
  ugc_services: {
    requiredKeywords: [
      "username",
      "display name",
      "item / service",
      "body type",
      "style / theme",
      "references",
      "custom details",
      "payment method",
      "fp or no"
    ],
    fieldOrder: [
      "username",
      "display name",
      "item / service",
      "body type",
      "style / theme",
      "references",
      "custom details",
      "payment method",
      "fp or no"
    ],
    fieldAliases: {
      "item / service": ["item", "service"],
      "style / theme": ["style", "theme"],
      references: ["refs"],
      "custom details": ["details"],
      "payment method": ["payment"],
      "fp or no": ["fastpass", "fp"]
    },
    minimumTriggerKeywords: 2,
    reviewRoleId: OWNER_ROLE_ID
  },
  discord_services: {
    reviewRoleId: OWNER_ROLE_ID
  },
  goodies_support: {
    requiredKeywords: [
      "premade / asset / support",
      "item wanted",
      "what you need help with",
      "references / screenshots",
      "extra info"
    ],
    fieldOrder: [
      "premade / asset / support",
      "item wanted",
      "what you need help with",
      "references / screenshots",
      "extra info"
    ],
    fieldAliases: {
      "premade / asset / support": ["premade", "asset", "support"],
      "what you need help with": ["help", "details"],
      "references / screenshots": ["references", "screenshots", "proof"],
      "extra info": ["extra"]
    },
    minimumTriggerKeywords: 2,
    reviewRoleId: ALERT_ROLE_ID
  }
});

const DISCORD_SERVICE_REVIEW_FORM_CONFIGS = Object.freeze({
  nitro: { formVariant: "nitro", reviewRoleId: OWNER_ROLE_ID },
  server_boosts: { formVariant: "server_boosts", reviewRoleId: OWNER_ROLE_ID },
  deco: { formVariant: "deco", reviewRoleId: OWNER_ROLE_ID },
  robux: { formVariant: "robux", reviewRoleId: OWNER_ROLE_ID },
  roblox_limiteds: { formVariant: "roblox_limiteds", reviewRoleId: OWNER_ROLE_ID }
});

function resolvePaymentKey(value) {
  const normalized = normalizeLookup(value).replace(/[\s-]+/g, "_");
  if (!normalized) return null;
  if (PAYMENT_METHOD_CONFIG[normalized]) return normalized;

  const aliasMap = {
    paypal: "paypal",
    pp: "paypal",
    cashapp: "cashapp",
    cash_app: "cashapp",
    "cash app": "cashapp",
    applepay: "apple_pay",
    apple_pay: "apple_pay",
    "apple pay": "apple_pay",
    robux: "robux",
    rbx: "robux",
    "roblox plus": "robux",
    gamepass: "robux",
    giftcard: "giftcards",
    giftcards: "giftcards",
    "gift card": "giftcards",
    "gift cards": "giftcards",
    trade: "trade",
    trades: "trade",
    barter: "trade"
  };

  return aliasMap[normalizeLookup(value)] || aliasMap[normalized] || null;
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeLookup(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[<@!>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isDiscordSnowflake(value) {
  return /^\d{17,20}$/.test(normalizeText(value));
}

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function canonicalReviewTicketType(ticketType) {
  const normalized = normalizeLookup(ticketType).replace(/[\s,]+/g, "_");
  if (["ugc", "ugc_services"].includes(normalized)) return "ugc_services";
  if (["purchases", "purchase", "discord_services", "discord_service"].includes(normalized)) return "discord_services";
  if (["goodies_support", "goodies", "support"].includes(normalized)) return "goodies_support";
  return normalized;
}

function resolveDiscordServiceFormVariant(text, preferredVariant = null) {
  const normalizedPreferred = normalizeLookup(preferredVariant);
  if (DISCORD_SERVICE_REVIEW_FORM_CONFIGS[normalizedPreferred]) return normalizedPreferred;

  const normalizedText = normalizeForKeywordCheck(text);
  let bestVariant = null;
  let bestScore = 0;
  for (const [variant, config] of Object.entries(DISCORD_SERVICE_REVIEW_FORM_CONFIGS)) {
    const fields = Array.isArray(config.fieldOrder) ? config.fieldOrder : [];
    const score = fields.filter((field) =>
      normalizedText.includes(normalizeForKeywordCheck(field))
    ).length;
    if (score > bestScore) {
      bestVariant = variant;
      bestScore = score;
    }
  }
  if (bestVariant && bestScore > 0) return bestVariant;

  const answerLineCount = getNormalizedNonEmptyLines(text).length;
  return (
    Object.entries(DISCORD_SERVICE_REVIEW_FORM_CONFIGS).find(
      ([, config]) => Array.isArray(config.fieldOrder) && config.fieldOrder.length > 0 && config.fieldOrder.length === answerLineCount
    )?.[0] || null
  );
}

function getReviewFormConfig(ticketType, text = "", formVariant = null) {
  const canonicalType = canonicalReviewTicketType(ticketType);
  if (canonicalType === "discord_services") {
    const resolvedVariant = resolveDiscordServiceFormVariant(text, formVariant);
    return resolvedVariant
      ? DISCORD_SERVICE_REVIEW_FORM_CONFIGS[resolvedVariant]
      : REVIEW_FORM_CONFIG.discord_services;
  }
  return REVIEW_FORM_CONFIG[canonicalType] || null;
}

function supportsTicketFormReview(ticketType) {
  const canonicalType = canonicalReviewTicketType(ticketType);
  return canonicalType !== "goodies_support" && Boolean(REVIEW_FORM_CONFIG[canonicalType]);
}

function supportsPaymentWorkflowTicketType(ticketType) {
  const canonicalType = canonicalReviewTicketType(ticketType);
  return supportsTicketFormReview(canonicalType) || ["discord_services", "goodies_support"].includes(canonicalType);
}

function joinLines(lines) {
  return (Array.isArray(lines) ? lines : [])
    .filter((line) => line !== null && line !== undefined && String(line).length > 0)
    .join("\n")
    .trim();
}

function truncateText(text, maxLength = 3800) {
  const normalized = normalizeText(text);
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(0, maxLength - 20)).trim()}\n\n...[truncated]`;
}

function padListText(values) {
  return (Array.isArray(values) ? values : []).filter(Boolean).join(", ");
}

function ensureWorkflowStore(client) {
  if (!(client.ticketOrderWorkflowByChannel instanceof Map)) {
    client.ticketOrderWorkflowByChannel = new Map();
  }
  return client.ticketOrderWorkflowByChannel;
}

function getWorkflowState(client, channelId) {
  return ensureWorkflowStore(client).get(channelId) || null;
}

function setWorkflowState(client, channelId, state) {
  ensureWorkflowStore(client).set(channelId, state);
  return state;
}

function clearWorkflowState(client, channelId) {
  ensureWorkflowStore(client).delete(channelId);
}

function supportsManagedTicketType(ticketType) {
  return ["ugc", "item"].includes(normalizeLookup(ticketType));
}

function parsePaymentMethodsEnv(name) {
  const raw = normalizeText(process.env[name]);
  if (!raw) return [];
  return raw
    .split(/[|,\n]/)
    .map((value) => resolvePaymentKey(value))
    .filter((value) => PAYMENT_METHOD_CONFIG[value]);
}

function getCreatorPaymentDetailsFromEnv(prefix) {
  const legacyPaypal = normalizeText(process.env[`${prefix}_PAYPAL`]);
  const legacyCashapp = normalizeText(process.env[`${prefix}_CASHAPP`]);
  const legacyApplePay = normalizeText(process.env[`${prefix}_APPLEPAY`]);
  const legacyRobloxProfile = normalizeText(
    process.env[`${prefix}_ROBLOX_PROFILE`] || process.env[`${prefix}_ROBUX`]
  );

  return {
    paypal: {
      name:
        normalizeText(process.env[`${prefix}_PAYPAL_NAME`]) ||
        (!isHttpPaymentLink(legacyPaypal) ? legacyPaypal : null) ||
        null,
      link:
        normalizeText(process.env[`${prefix}_PAYPAL_LINK`]) ||
        (isHttpPaymentLink(legacyPaypal) ? legacyPaypal : null) ||
        null
    },
    cashapp: {
      name:
        normalizeText(process.env[`${prefix}_CASHAPP_NAME`]) ||
        (!isHttpPaymentLink(legacyCashapp) ? legacyCashapp : null) ||
        null,
      link:
        normalizeText(process.env[`${prefix}_CASHAPP_LINK`]) ||
        (isHttpPaymentLink(legacyCashapp) ? legacyCashapp : null) ||
        null
    },
    apple_pay: {
      name: normalizeText(process.env[`${prefix}_APPLEPAY_NAME`]) || null,
      phone: normalizeText(process.env[`${prefix}_APPLEPAY_PHONE`]) || legacyApplePay || null
    },
    robux: {
      name: normalizeText(process.env[`${prefix}_ROBLOX_PAYMENT_NAME`]) || null,
      profileLink:
        normalizeText(process.env[`${prefix}_ROBLOX_PROFILE_LINK`]) || legacyRobloxProfile || null
    },
    giftcards: {},
    trade: {}
  };
}

function getDefaultCreatorTemplates() {
  return {
    ugc: {
      requiredKeywords: [
        "selected creator",
        "items ordered",
        "text / name",
        "scale",
        "style / theme",
        "references",
        "colors + charms",
        "payment method",
        "fastpass / upload"
      ],
      lines: [
        "selected creator:",
        "items ordered:",
        "text / name:",
        "scale:",
        "style / theme:",
        "references:",
        "colors + charms:",
        "payment method:",
        "fastpass / upload:"
      ]
    },
    item: {
      requiredKeywords: [
        "selected creator",
        "items ordered",
        "item type",
        "duration",
        "quantity",
        "payment method"
      ],
      lines: [
        "selected creator:",
        "items ordered:",
        "item type:",
        "duration:",
        "quantity:",
        "payment method:",
        "extra details:"
      ]
    }
  };
}

function getDefaultCreators() {
  return getConfiguredCreatorIdentities()
    .map((identity) => {
      const configuredPayments = parsePaymentMethodsEnv(`${identity.envPrefix}_PAYMENT_METHODS`);
      const requiredPayments = REQUIRED_CREATOR_PAYMENT_METHODS[identity.key] || [];
      const acceptedPayments = PAYMENT_METHOD_DISPLAY_ORDER.filter((methodKey) =>
        [...configuredPayments, ...requiredPayments].includes(methodKey)
      );
      return {
        key: identity.key,
        label: identity.label,
        userId: identity.userId,
        aliases: identity.aliases,
        acceptedPayments,
        paymentDetails: getCreatorPaymentDetailsFromEnv(identity.envPrefix),
        templates: getDefaultCreatorTemplates()
      };
    });
}

function normalizePaymentDetailObject(entry, methodKey) {
  const rawMethod = entry?.paymentDetails?.[methodKey];
  const rawObject = rawMethod && typeof rawMethod === "object" ? rawMethod : {};
  const legacyValue = typeof rawMethod === "string" ? normalizeText(rawMethod) : null;

  if (methodKey === "paypal") {
    return {
      name: normalizeText(rawObject.name || entry?.paypalName) || null,
      link: normalizeText(rawObject.link || entry?.paypalLink || legacyValue || entry?.paypal) || null
    };
  }
  if (methodKey === "cashapp") {
    return {
      name: normalizeText(rawObject.name || entry?.cashappName || entry?.cashAppName) || null,
      link:
        normalizeText(
          rawObject.link || entry?.cashappLink || entry?.cashAppLink || legacyValue || entry?.cashapp || entry?.cashApp
        ) || null
    };
  }
  if (methodKey === "apple_pay") {
    return {
      name: normalizeText(rawObject.name || entry?.applePayName || entry?.apple_pay_name) || null,
      phone:
        normalizeText(
          rawObject.phone ||
            entry?.applePayPhone ||
            entry?.apple_pay_phone ||
            legacyValue ||
            entry?.apple_pay ||
            entry?.applepay ||
            entry?.applePay
        ) || null
    };
  }
  if (methodKey === "robux") {
    return {
      name: normalizeText(rawObject.name || entry?.robloxPaymentName || entry?.robuxName) || null,
      profileLink:
        normalizeText(
          rawObject.profileLink ||
            rawObject.link ||
            entry?.robloxProfileLink ||
            entry?.robuxProfileLink ||
            legacyValue ||
            entry?.robux
        ) || null
    };
  }

  return {};
}

function normalizeCreatorConfigEntry(entry, fallbackIndex = 0) {
  const key =
    normalizeLookup(
      entry?.key ||
        entry?.value ||
        entry?.label ||
        entry?.name ||
        entry?.username ||
        entry?.userName ||
        entry?.handle ||
        `creator_${fallbackIndex + 1}`
    ) || `creator_${fallbackIndex + 1}`;
  const label =
    normalizeText(
      entry?.label ||
        entry?.name ||
        entry?.username ||
        entry?.userName ||
        entry?.handle ||
        entry?.key ||
        `creator ${fallbackIndex + 1}`
    ) || `creator ${fallbackIndex + 1}`;
  const rawUserId = normalizeText(entry?.userId || entry?.id);
  const userId = isDiscordSnowflake(rawUserId) ? rawUserId : null;
  const aliases = [
    key,
    label,
    normalizeText(entry?.username),
    normalizeText(entry?.userName),
    normalizeText(entry?.handle),
    ...((Array.isArray(entry?.aliases) ? entry.aliases : [])
      .map((alias) => normalizeText(alias))
      .filter(Boolean))
  ];

  const acceptedPaymentsSource = Array.isArray(entry?.acceptedPayments)
    ? entry.acceptedPayments
    : Array.isArray(entry?.paymentMethods)
      ? entry.paymentMethods
      : [];

  const acceptedPayments = acceptedPaymentsSource
    .map((value) => resolvePaymentKey(value))
    .filter((value) => PAYMENT_METHOD_CONFIG[value]);

  const paymentDetails = {
    paypal: normalizePaymentDetailObject(entry, "paypal"),
    cashapp: normalizePaymentDetailObject(entry, "cashapp"),
    apple_pay: normalizePaymentDetailObject(entry, "apple_pay"),
    robux: normalizePaymentDetailObject(entry, "robux"),
    giftcards: {},
    trade: {}
  };

  const templates = {};
  for (const ticketType of ["ugc", "item"]) {
    const template = entry?.templates?.[ticketType];
    templates[ticketType] = {
      requiredKeywords: (Array.isArray(template?.requiredKeywords) ? template.requiredKeywords : [])
        .map((value) => normalizeText(value))
        .filter(Boolean),
      lines: (Array.isArray(template?.lines) ? template.lines : [])
        .map((value) => normalizeText(value))
        .filter(Boolean)
    };
  }

  return {
    key,
    label,
    userId,
    aliases: [...new Set(aliases.map((alias) => normalizeLookup(alias)).filter(Boolean))],
    acceptedPayments: acceptedPayments.length
      ? acceptedPayments
      : ["paypal", "cashapp", "apple_pay", "robux", "giftcards", "trade"],
    paymentDetails,
    templates
  };
}

function getConfiguredCreators() {
  return getDefaultCreators().map((entry, index) => normalizeCreatorConfigEntry(entry, index));
}

function getCreatorByLookup(value) {
  const lookup = normalizeLookup(value);
  if (!lookup) return null;
  return (
    getConfiguredCreators().find(
      (creator) =>
        creator.key === lookup ||
        creator.aliases.includes(lookup) ||
        normalizeLookup(creator.userId) === lookup
    ) || null
  );
}

function getCreatorByUserId(userId) {
  const normalized = normalizeText(userId);
  if (!normalized) return null;
  return getConfiguredCreators().find((creator) => creator.userId === normalized) || null;
}

function getTemplateFor(ticketType, creator) {
  const normalizedTicketType = normalizeLookup(ticketType);
  const creatorTemplate = creator?.templates?.[normalizedTicketType] || null;
  if (creatorTemplate?.requiredKeywords?.length || creatorTemplate?.lines?.length) {
    return creatorTemplate;
  }

  const defaults = normalizeCreatorConfigEntry(getDefaultCreators()[0], 0).templates[normalizedTicketType];
  return defaults || { requiredKeywords: [], lines: [] };
}

function memberHasAnyRole(member, roleIds) {
  const normalizedRoleIds = Array.isArray(roleIds) ? roleIds : [];
  if (!member || normalizedRoleIds.length === 0) return false;
  if (member.roles?.cache?.some) {
    return member.roles.cache.some((role) => normalizedRoleIds.includes(role.id));
  }

  const rawRoleIds = Array.isArray(member.roles)
    ? member.roles
    : Array.isArray(member.roles?.value)
      ? member.roles.value
      : [];

  return rawRoleIds.some((roleId) => normalizedRoleIds.includes(roleId));
}

function canUseStaffControls(member, state, client, channelId) {
  if (!member) return false;
  if (memberHasAdminRole(member)) return true;
  if (memberHasAnyRole(member, STAFF_ROLE_IDS)) return true;

  if (state?.creator?.userId && member.id === state.creator.userId) return true;

  const ticketMeta = client?.ticketMetaByChannel?.get?.(channelId) || null;
  if (ticketMeta?.claimedByUserId && member.id === ticketMeta.claimedByUserId) return true;

  return false;
}

function buildThemeEmbed(description, color = THEME_COLOR) {
  return new EmbedBuilder().setColor(color).setDescription(truncateText(description));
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

function applyWorkflowButtonEmoji(button, rawEmoji) {
  const emoji = resolveConfiguredComponentEmoji(rawEmoji);
  if (emoji) {
    button.setEmoji(emoji);
  }
  return button;
}

function getWorkflowButtonEmoji(key) {
  return EDITABLE_TICKET_ORDER_FLOW_TEXT?.buttonEmojis?.[key] || "";
}

function getPromptFormText(ticketType) {
  const canonicalType = canonicalReviewTicketType(ticketType);
  if (canonicalType === "ugc_services") return normalizeText(UGC_SERVICES_FORM_TEXT);
  if (canonicalType === "discord_services") return normalizeText(DISCORD_SERVICES_FORM_TEXT);
  if (canonicalType === "goodies_support") return normalizeText(GOODIES_SUPPORT_FORM_TEXT);

  const normalizedType = normalizeLookup(ticketType);
  if (normalizedType === "ugc") return normalizeText(UGC_FORM_TEXT);
  return "";
}

function buildPromptEmbed(state) {
  const formText = getPromptFormText(state?.ticketType);
  const description = formText
    ? joinLines([formText, "", TICKET_ORDER_FLOW_COPY.promptFooter])
    : TICKET_ORDER_FLOW_COPY.prompt({
        userMention: state?.ownerId ? `<@${state.ownerId}>` : "someone"
      });

  return truncateText(description, 1950);
}

function buildPromptButtons() {
  return new ActionRowBuilder().addComponents(
    applyWorkflowButtonEmoji(
      new ButtonBuilder()
        .setCustomId(BUTTON_IDS.promptDone)
        .setLabel(TICKET_ORDER_FLOW_COPY.buttons.done)
        .setStyle(ButtonStyle.Secondary),
      getWorkflowButtonEmoji("done")
    )
  );
}

function buildSummaryButtons() {
  return new ActionRowBuilder().addComponents(
    applyWorkflowButtonEmoji(
      new ButtonBuilder()
        .setCustomId(BUTTON_IDS.addMore)
        .setLabel(TICKET_ORDER_FLOW_COPY.buttons.addMore)
        .setStyle(ButtonStyle.Secondary),
      getWorkflowButtonEmoji("addMore")
    ),
    applyWorkflowButtonEmoji(
      new ButtonBuilder()
        .setCustomId(BUTTON_IDS.summaryDone)
        .setLabel(TICKET_ORDER_FLOW_COPY.buttons.done)
        .setStyle(ButtonStyle.Secondary),
      getWorkflowButtonEmoji("done")
    )
  );
}

function buildReviewButtons() {
  return new ActionRowBuilder().addComponents(
    applyWorkflowButtonEmoji(
      new ButtonBuilder()
        .setCustomId(BUTTON_IDS.reviewAccept)
        .setLabel(TICKET_ORDER_FLOW_COPY.buttons.accept)
        .setStyle(ButtonStyle.Secondary),
      getWorkflowButtonEmoji("accept")
    ),
    applyWorkflowButtonEmoji(
      new ButtonBuilder()
        .setCustomId(BUTTON_IDS.reviewDeny)
        .setLabel(TICKET_ORDER_FLOW_COPY.buttons.deny)
        .setStyle(ButtonStyle.Secondary),
      getWorkflowButtonEmoji("deny")
    )
  );
}

function buildDenyReasonModal() {
  return new ModalBuilder()
    .setCustomId(MODAL_IDS.denyReason)
    .setTitle("deny order")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId(MODAL_FIELD_IDS.denyReason)
          .setLabel("reason")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
          .setMaxLength(1000)
      )
    );
}

function buildDenyButtons() {
  return new ActionRowBuilder().addComponents(
    applyWorkflowButtonEmoji(
      new ButtonBuilder()
        .setCustomId(BUTTON_IDS.denyRedo)
        .setLabel(TICKET_ORDER_FLOW_COPY.buttons.redo)
        .setStyle(ButtonStyle.Secondary),
      getWorkflowButtonEmoji("redo")
    ),
    applyWorkflowButtonEmoji(
      new ButtonBuilder()
        .setCustomId(BUTTON_IDS.denyWait)
        .setLabel(TICKET_ORDER_FLOW_COPY.buttons.wait)
        .setStyle(ButtonStyle.Secondary),
      getWorkflowButtonEmoji("wait")
    )
  );
}

function buildPaidButton() {
  return new ActionRowBuilder().addComponents(
    applyWorkflowButtonEmoji(
      new ButtonBuilder()
        .setCustomId(BUTTON_IDS.paid)
        .setLabel(TICKET_ORDER_FLOW_COPY.buttons.paid)
        .setStyle(ButtonStyle.Secondary),
      getWorkflowButtonEmoji("paid")
    )
  );
}

function buildConfirmButton() {
  return new ActionRowBuilder().addComponents(
    applyWorkflowButtonEmoji(
      new ButtonBuilder()
        .setCustomId(BUTTON_IDS.confirm)
        .setLabel(TICKET_ORDER_FLOW_COPY.buttons.confirm)
        .setStyle(ButtonStyle.Secondary),
      getWorkflowButtonEmoji("confirm")
    )
  );
}

function buildPaymentSelectRow(methodKeys, disabled = false, includeEmojis = true) {
  const select = new StringSelectMenuBuilder()
    .setCustomId(PAYMENT_SELECT_ID)
    .setPlaceholder(TICKET_ORDER_FLOW_COPY.paymentSelectPlaceholder)
    .setDisabled(disabled);

  for (const methodKey of methodKeys) {
    const config = PAYMENT_METHOD_CONFIG[methodKey];
    if (!config) continue;

    const option = new StringSelectMenuOptionBuilder()
        .setLabel(String(formatPaymentMethodDisplay(methodKey) || config.label || methodKey).slice(0, 100))
        .setValue(methodKey);

    const emoji = includeEmojis
      ? resolveConfiguredComponentEmoji(
          EDITABLE_TICKET_ORDER_FLOW_TEXT?.paymentMethodOptionEmojis?.[methodKey]
        )
      : null;
    if (emoji) {
      option.setEmoji(emoji);
    }

    select.addOptions(option);
  }

  return new ActionRowBuilder().addComponents(select);
}

function formatPaymentMethodDisplay(methodKey) {
  const normalized = normalizeLookup(methodKey);
  const displayMap = {
    robux: "◟﹒robux ﹒",
    paypal: "◟﹒paypal ﹒ ",
    cashapp: "◟﹒cashapp ﹒ ",
    apple_pay: "◟﹒apple pay ﹒ ",
    giftcards: "◟﹒giftcards ﹒ ",
    trade: "◟﹒trade ﹒ "
  };
  return displayMap[normalized] || normalized.replace(/_/g, " ") || "payment";
}

function isHttpPaymentLink(value) {
  return /^https?:\/\/\S+$/i.test(normalizeText(value));
}

function sanitizePaymentLinkLabel(value, fallback = "pay here") {
  const normalized = normalizeText(value)
    .replace(/[\[\]]/g, "")
    .slice(0, 100);
  return normalized || fallback;
}

function inferPaymentLinkLabel(link, methodKey) {
  if (!isHttpPaymentLink(link)) return null;
  try {
    const parsed = new URL(link);
    const finalPathPart = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).pop() || "");
    if (!finalPathPart) return null;
    return methodKey === "cashapp" && !finalPathPart.startsWith("$") ? `$${finalPathPart}` : finalPathPart;
  } catch {
    return null;
  }
}

function buildPaymentDestination({ name, link, fallbackLabel, displayPrefix = "" }) {
  const safeLink = normalizeText(link);
  const rawSafeName = sanitizePaymentLinkLabel(name || inferPaymentLinkLabel(safeLink), fallbackLabel);
  const safeName = displayPrefix === "$" ? rawSafeName.replace(/^\$+/, "") : rawSafeName;
  if (isHttpPaymentLink(safeLink)) {
    return `[${displayPrefix}${safeName}](<${safeLink}>)`;
  }
  if (safeLink) {
    return safeName === fallbackLabel ? safeLink : `${displayPrefix}${safeName} — ${safeLink}`;
  }
  return `**${displayPrefix}${safeName}**`;
}

function getPaymentMethodTemplateValues(methodKey, state = {}) {
  const normalized = normalizeLookup(methodKey);
  const manualLink = normalizeText(state?.payment?.link);
  const configuredCreator =
    getCreatorByUserId(state?.creator?.userId) ||
    getCreatorByLookup(state?.creator?.key || state?.creator?.label);
  const paymentDetails = configuredCreator?.paymentDetails || state?.creator?.paymentDetails || {};
  const paypalDetails = paymentDetails.paypal || {};
  const cashappDetails = paymentDetails.cashapp || {};
  const applePayDetails = paymentDetails.apple_pay || {};
  const robuxDetails = paymentDetails.robux || {};

  const paypalLink = isHttpPaymentLink(manualLink) && normalized === "paypal" ? manualLink : paypalDetails.link;
  const cashappLink = isHttpPaymentLink(manualLink) && normalized === "cashapp" ? manualLink : cashappDetails.link;
  const robloxProfileLink =
    isHttpPaymentLink(manualLink) && normalized === "robux" ? manualLink : robuxDetails.profileLink;
  const applePayPhone =
    normalized === "apple_pay" && manualLink && !isHttpPaymentLink(manualLink)
      ? manualLink
      : applePayDetails.phone;
  const rawAmount = normalizeText(state?.payment?.amount) || "N/A";
  const amount = /^\d+(?:\.\d{1,2})?$/.test(rawAmount) ? `$${rawAmount}` : rawAmount;
  const isBambi = configuredCreator?.key === "creator_b";
  const giftcardNames = isBambi
    ? ["Roblox", "Steam", "Vanilla Visa", "DoorDash"]
    : ["Roblox", "Amazon", "Apple", "Google Play", "Starbucks", "Sephora", "Ulta Beauty", "Target", "Visa / Vanilla", "Nintendo eShop", "PlayStation"];

  return {
    methodLabel: formatPaymentMethodDisplay(normalized),
    amount,
    giftcardName: isBambi ? "shortloafie" : "paciqii",
    giftcardList: giftcardNames.map((name) => `<:cc:1568662498754826542> ${name}`).join("\n"),
    paymentDestination:
      normalized === "paypal"
        ? buildPaymentDestination({
            name: paypalDetails.name,
            link: paypalLink,
            fallbackLabel: "pay here",
            displayPrefix: "$"
          })
        : buildPaymentDestination({
            name: cashappDetails.name,
            link: cashappLink,
            fallbackLabel: "pay here"
          }),
    applePayName: normalizeText(applePayDetails.name) || "ask the creator",
    applePayPhone: normalizeText(applePayPhone) || "ask the creator",
    robloxPaymentName: normalizeText(robuxDetails.name) || "creator",
    robloxPaymentDestination: buildPaymentDestination({
      name: isHttpPaymentLink(robloxProfileLink) ? "pay here" : null,
      link: robloxProfileLink,
      fallbackLabel: "ask the creator for their Roblox profile"
    })
  };
}

function getTicketLabel(ticketType) {
  if (normalizeLookup(ticketType) === "ugc") return "comms / ugc";
  if (normalizeLookup(ticketType) === "item") return "item";
  return normalizeText(ticketType) || "order";
}

function buildFormatEmbed(ticketType, creator = null) {
  const template = getTemplateFor(ticketType, creator);
  const creatorLabel = creator?.userId ? `<@${creator.userId}>` : creator?.label || null;
  const description = TICKET_ORDER_FLOW_COPY.format({
    ticketLabel: getTicketLabel(ticketType),
    creatorLabel,
    keywordsText: padListText(template.requiredKeywords),
    templateText: joinLines(template.lines)
  });

  return buildThemeEmbed(description);
}

function extractCreatorFromText(text) {
  const normalizedText = String(text || "");
  const creatorMatch =
    normalizedText.match(/selected creator\s*:\s*(.+)/i) ||
    normalizedText.match(/creator\s*:\s*(.+)/i);

  if (!creatorMatch?.[1]) return null;

  const creatorValue = normalizeText(creatorMatch[1]).split("\n")[0].trim();
  const mentionMatch = creatorValue.match(/<@!?(\d{17,20})>/);
  if (mentionMatch?.[1]) {
    return getCreatorByUserId(mentionMatch[1]);
  }

  return getCreatorByLookup(creatorValue);
}

function extractItemsOrderedFromText(text) {
  const normalizedText = String(text || "");
  const match =
    normalizedText.match(/items ordered\s*:\s*(.+)/i) ||
    normalizedText.match(/item(?:s)? ordered\s*:\s*(.+)/i) ||
    normalizedText.match(/item details\s*:\s*(.+)/i) ||
    normalizedText.match(/commission\s*type\s*:?\s*(.+)/i) ||
    normalizedText.match(/what item\(s\) are you ordering\s*:?\s*(.+)/i) ||
    normalizedText.match(/what are you ordering\s*:?\s*(.+)/i);

  return normalizeText(match?.[1] || "").split("\n")[0].trim() || null;
}

function normalizeForKeywordCheck(text) {
  return String(text || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFieldValue(text, labels) {
  const lines = String(text || "").split(/\r?\n/);
  const normalizedLabels = (Array.isArray(labels) ? labels : [labels])
    .map((label) => normalizeText(label))
    .filter(Boolean);

  for (const rawLine of lines) {
    const line = normalizeText(rawLine).normalize("NFKC").replace(/\*\*/g, "");
    if (!line) continue;

    for (const label of normalizedLabels) {
      const match = line.match(
        new RegExp(`^.*?${escapeRegex(label)}\\s*(?:[:：]|𓂃|-)\\s*(.+)$`, "i")
      );
      if (match?.[1]) {
        return normalizeText(match[1]);
      }
    }
  }

  return null;
}

function matchesFieldLabel(line, label) {
  return new RegExp(`^.*?${escapeRegex(label)}\\s*(?:[:：]|𓂃|-)`, "i").test(
    normalizeText(line).normalize("NFKC").replace(/\*\*/g, "")
  );
}

function cleanFormValueLine(line) {
  return normalizeText(
    String(line || "")
      .replace(/^[>|\-•*]+\s*/u, "")
      .replace(/^[┊╰❛]+\s*﹒?\s*/u, "")
      .replace(/^\.+\s+/u, "")
  );
}

function extractFieldValueFromLines(lines, labels, allLabels) {
  const normalizedLabels = (Array.isArray(labels) ? labels : [labels])
    .map((label) => normalizeText(label))
    .filter(Boolean);
  const labelSet = (Array.isArray(allLabels) ? allLabels : normalizedLabels)
    .map((label) => normalizeText(label))
    .filter(Boolean);

  for (let index = 0; index < lines.length; index += 1) {
    const line = normalizeText(lines[index]).normalize("NFKC").replace(/\*\*/g, "");
    if (!line) continue;

    for (const label of normalizedLabels) {
      const inlineMatch = line.match(
        new RegExp(`^.*?${escapeRegex(label)}\\s*(?:[:：]|𓂃|-)\\s*(.+)$`, "i")
      );
      if (inlineMatch?.[1]) {
        return cleanFormValueLine(inlineMatch[1]);
      }

      if (matchesFieldLabel(line, label)) {
        for (let nextIndex = index + 1; nextIndex < lines.length; nextIndex += 1) {
          const nextLine = normalizeText(lines[nextIndex]).normalize("NFKC").replace(/\*\*/g, "");
          if (!nextLine) continue;
          if (labelSet.some((fieldLabel) => matchesFieldLabel(nextLine, fieldLabel))) break;
          return cleanFormValueLine(nextLine);
        }
      }
    }
  }

  return null;
}

function getNormalizedNonEmptyLines(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => normalizeText(line))
    .filter(Boolean);
}

function toCamelKey(fieldName) {
  const normalized = normalizeLookup(fieldName).replace(/[^a-z0-9]+/g, " ");
  return normalized
    .split(" ")
    .filter(Boolean)
    .map((part, index) => (index === 0 ? part : `${part.charAt(0).toUpperCase()}${part.slice(1)}`))
    .join("");
}

function extractStructuredFormFields(text, ticketType, formVariant = null) {
  const config = getReviewFormConfig(ticketType, text, formVariant);
  if (!config?.fieldOrder?.length) {
    return {
      fields: {},
      usedPositional: false,
      hasExplicitLabels: false,
      hasMultipleFieldsOnOneLine: false,
      answerLineCount: 0,
      expectedLineCount: 0
    };
  }

  const lines = getNormalizedNonEmptyLines(text);
  const fieldOrder = config.fieldOrder;
  const fieldAliases = config.fieldAliases || {};
  const getFieldLabels = (field) => [
    field,
    ...(Array.isArray(fieldAliases[field]) ? fieldAliases[field] : [])
  ];
  const allFieldLabels = [...new Set(fieldOrder.flatMap((field) => getFieldLabels(field)))];
  const hasExplicitLabels = lines.some((line) =>
    allFieldLabels.some((label) => matchesFieldLabel(line, label))
  );
  const hasMultipleFieldsOnOneLine = lines.some((line) => {
    const matchingFields = fieldOrder.filter((field) =>
      getFieldLabels(field).some((label) => matchesFieldLabel(line, label))
    );
    const mostSpecificMatchingFields = matchingFields.filter((field) => {
      const normalizedField = normalizeForKeywordCheck(field);
      return !matchingFields.some((otherField) => {
        if (otherField === field) return false;
        const normalizedOtherField = normalizeForKeywordCheck(otherField);
        return normalizedOtherField.length > normalizedField.length && normalizedOtherField.includes(normalizedField);
      });
    });
    return mostSpecificMatchingFields.length > 1;
  });

  let positionalValues = null;
  if (!hasExplicitLabels) {
    const optionalLeadingCount = Array.isArray(config.optionalLeadingFields) ? config.optionalLeadingFields.length : 0;

    if (lines.length === fieldOrder.length) {
      positionalValues = Object.fromEntries(fieldOrder.map((field, index) => [field, lines[index] || null]));
    } else if (
      optionalLeadingCount > 0 &&
      lines.length >= fieldOrder.length - optionalLeadingCount
    ) {
      positionalValues = {};
      for (let index = 0; index < fieldOrder.length; index += 1) {
        positionalValues[fieldOrder[index]] =
          index < optionalLeadingCount ? null : lines[index - optionalLeadingCount] || null;
      }
    }
  }

  const fields = {};
  for (const field of fieldOrder) {
    fields[toCamelKey(field)] =
      extractFieldValueFromLines(lines, getFieldLabels(field), allFieldLabels) ||
      positionalValues?.[field] ||
      null;
  }

  return {
    fields,
    usedPositional: Boolean(positionalValues),
    hasExplicitLabels,
    hasMultipleFieldsOnOneLine,
    answerLineCount: lines.length,
    expectedLineCount: fieldOrder.length
  };
}

function buildManualCreator(label) {
  const normalizedLabel = normalizeText(label);
  if (!normalizedLabel) return null;

  const mentionMatch = normalizedLabel.match(/<@!?(\d{17,20})>/);
  if (mentionMatch?.[1]) {
    const matchedByUserId = getCreatorByUserId(mentionMatch[1]);
    if (matchedByUserId) return matchedByUserId;
  }

  const matchedCreator = getCreatorByLookup(normalizedLabel);
  if (matchedCreator) return matchedCreator;

  return {
    key: normalizeLookup(normalizedLabel).replace(/\s+/g, "_") || "creator",
    label: normalizedLabel,
    userId: null,
    aliases: [normalizeLookup(normalizedLabel)].filter(Boolean),
    acceptedPayments: []
  };
}

function extractItemsOrderedFromForm(text, ticketType, formVariant = null) {
  const canonicalType = canonicalReviewTicketType(ticketType);

  if (canonicalType === "ugc_services") {
    return extractStructuredFormFields(text, canonicalType, formVariant).fields.itemService || null;
  }

  if (canonicalType === "discord_services") {
    const resolvedVariant = resolveDiscordServiceFormVariant(text, formVariant);
    const fields = extractStructuredFormFields(text, canonicalType, resolvedVariant).fields;
    if (resolvedVariant === "decor") return fields.decoWanted || null;
    if (resolvedVariant === "nitro") {
      return fields.duration ? `Discord Nitro - ${fields.duration}` : "Discord Nitro";
    }
    if (resolvedVariant === "boosts") {
      return [fields.numberOfBoosts ? `${fields.numberOfBoosts} boosts` : "Discord boosts", fields.duration]
        .filter(Boolean)
        .join(" - ");
    }
    return null;
  }

  if (canonicalType === "goodies_support") {
    const fields = extractStructuredFormFields(text, canonicalType, formVariant).fields;
    return fields.itemWanted || fields.premadeAssetSupport || null;
  }

  return null;
}

function isDisallowedStandaloneAnswer(value) {
  const normalized = normalizeLookup(value);
  if (["!", "."].includes(normalized)) return true;
  const alphanumericOnly = normalized.replace(/[^\p{L}\p{N}]+/gu, "");
  return alphanumericOnly === "x";
}

function analyzeTicketFormSubmission(text, ticketType, formVariant = null) {
  const canonicalType = canonicalReviewTicketType(ticketType);
  const resolvedFormVariant =
    canonicalType === "discord_services"
      ? resolveDiscordServiceFormVariant(text, formVariant)
      : null;
  const config = getReviewFormConfig(ticketType, text, resolvedFormVariant);
  if (!config) return { shouldHandle: false };

  const trimmed = normalizeText(text);
  if (!trimmed || trimmed.startsWith(".")) {
    return { shouldHandle: false };
  }

  if (!Array.isArray(config.fieldOrder) || config.fieldOrder.length === 0) {
    return { shouldHandle: false };
  }

  const structuredFields = extractStructuredFormFields(trimmed, ticketType, resolvedFormVariant);

  if (structuredFields.hasMultipleFieldsOnOneLine) {
    return {
      shouldHandle: true,
      ok: false,
      reason: "answers_not_separate",
      formVariant: resolvedFormVariant
    };
  }

  if (!structuredFields.hasExplicitLabels && !structuredFields.usedPositional) {
    const normalizedSubmission = normalizeForKeywordCheck(trimmed);
    const matchedFieldSignals = config.fieldOrder.filter((field) =>
      normalizedSubmission.includes(normalizeForKeywordCheck(field))
    );
    if (matchedFieldSignals.length < 2) {
      return { shouldHandle: false };
    }
    return {
      shouldHandle: true,
      ok: false,
      reason: structuredFields.answerLineCount <= 1 ? "answers_not_separate" : "wrong_line_count",
      actualLineCount: structuredFields.answerLineCount,
      expectedLineCount: structuredFields.expectedLineCount,
      formVariant: resolvedFormVariant || formVariant || null
    };
  }

  if (structuredFields.hasExplicitLabels || structuredFields.usedPositional) {
    const missingKeywords = config.requiredKeywords.filter(
      (keyword) => !structuredFields.fields[toCamelKey(keyword)]
    );

    if (missingKeywords.length) {
      return {
        shouldHandle: true,
        ok: false,
        reason: "missing_keywords",
        missingKeywords,
        formVariant: resolvedFormVariant
      };
    }

    const invalidFields = config.requiredKeywords.filter((keyword) => {
      const value = structuredFields.fields[toCamelKey(keyword)];
      return !hasMeaningfulText(value) || isDisallowedStandaloneAnswer(value);
    });
    if (invalidFields.length) {
      return {
        shouldHandle: true,
        ok: false,
        reason: "invalid_details",
        invalidFields,
        invalidAnswers: invalidFields.map((field) => ({
          field,
          value: structuredFields.fields[toCamelKey(field)]
        })),
        formVariant: resolvedFormVariant
      };
    }

    return {
      shouldHandle: true,
      ok: true,
      itemsOrdered: extractItemsOrderedFromForm(trimmed, ticketType, resolvedFormVariant),
      creatorLabel: null,
      formVariant: resolvedFormVariant
    };
  }

  return {
    shouldHandle: true,
    ok: false,
    reason: "invalid_layout",
    formVariant: resolvedFormVariant || formVariant || null
  };
}

async function extractInitialOrderFormTextFromChannel(channel, ticketType) {
  if (!channel?.messages?.fetch || !supportsManagedTicketType(ticketType)) return null;
  const recentMessages = await channel.messages.fetch({ limit: 20 }).catch(() => null);
  if (!recentMessages?.size) return null;

  const markers =
    normalizeLookup(ticketType) === "ugc"
      ? ["text / name", "scale", "style / theme", "references", "colors + charms"]
      : ["item type", "item name/details", "duration", "quantity", "payment method"];

  for (const message of recentMessages.values()) {
    if (!message.author?.bot) continue;
    for (const embed of message.embeds || []) {
      const description = normalizeText(embed?.description);
      if (!description) continue;
      if (!markers.some((marker) => description.toLowerCase().includes(marker.toLowerCase()))) continue;
      return description;
    }
  }

  return null;
}

function buildDetailsText(detailsBlocks) {
  const lines = [];
  for (const block of Array.isArray(detailsBlocks) ? detailsBlocks : []) {
    const text = truncateText(block, 900);
    if (!text) continue;
    lines.push(text);
  }

  return truncateText(lines.join("\n\n"), 2200) || "N/A";
}

function buildSummaryEmbed(state) {
  const selectedPaymentMethod = normalizeText(state?.payment?.selectedMethod);
  const hintedPaymentMethod = resolvePaymentKey(state?.payment?.methodHint || "");
  const paymentDisplay = selectedPaymentMethod
    ? formatPaymentMethodDisplay(selectedPaymentMethod)
    : hintedPaymentMethod
      ? formatPaymentMethodDisplay(hintedPaymentMethod)
      : "not set yet";
  const totalDisplay = normalizeText(state?.payment?.amount) || "not set yet";

  const description = TICKET_ORDER_FLOW_COPY.summary({
    item: state.itemsOrdered || "N/A",
    total: totalDisplay,
    payment: paymentDisplay
  });

  return buildThemeEmbed(description);
}

function getReviewRoleId(ticketType) {
  return normalizeText(getReviewFormConfig(ticketType)?.reviewRoleId) || ALERT_ROLE_ID;
}

function getReviewAudienceText(state) {
  const roleId = getReviewRoleId(state?.ticketType);
  return roleId ? `<@&${roleId}>` : "staff";
}

function getReviewAudienceLabel(state) {
  const roleId = getReviewRoleId(state?.ticketType);
  if (roleId === OWNER_ROLE_ID) return "owner";
  if (roleId === VERIFIED_CREATOR_ROLE_ID) return "creator";
  return "staff";
}

function buildReviewPendingEmbed(state) {
  return buildThemeEmbed(
    TICKET_ORDER_FLOW_COPY.reviewPending({
      creatorsText: getReviewAudienceText(state),
      reviewerLabel: getReviewAudienceLabel(state)
    })
  );
}

function getReviewMentionPayload(state) {
  const roleId = getReviewRoleId(state?.ticketType);
  if (!roleId) {
    return {
      content: undefined,
      allowedMentions: undefined
    };
  }

  return {
    content: `<@&${roleId}>`,
    allowedMentions: {
      roles: [roleId],
      users: [],
      repliedUser: false
    }
  };
}

async function postOrUpdateReviewRequest(client, channel, state) {
  const reviewEmbed = buildReviewPendingEmbed(state);
  const mentionPayload = getReviewMentionPayload(state);

  if (state.reviewMessageId) {
    const existing = await channel.messages.fetch(state.reviewMessageId).catch(() => null);
    if (existing) {
      await existing
        .edit({
          content: mentionPayload.content,
          embeds: [reviewEmbed],
          components: [buildReviewButtons()],
          allowedMentions: mentionPayload.allowedMentions
        })
        .catch(() => null);
      return existing;
    }
  }

  const sent = await channel
    .send({
      content: mentionPayload.content,
      embeds: [reviewEmbed],
      components: [buildReviewButtons()],
      allowedMentions: mentionPayload.allowedMentions
    })
    .catch(() => null);

  if (sent && typeof client.registerInteractiveMessage === "function") {
    client.registerInteractiveMessage(sent);
  }

  return sent;
}

async function replyToReviewRequest(reviewMessage, state) {
  if (!reviewMessage?.reply) return null;

  const mentionPayload = getReviewMentionPayload(state);
  return reviewMessage.reply({
    content: TICKET_ORDER_FLOW_COPY.reviewReplyBump({
      creatorsText: mentionPayload.content
    }),
    allowedMentions: mentionPayload.allowedMentions
  }).catch(() => null);
}

function resolveAllowedPaymentMethods(state, overrideMethodText = "") {
  const creatorKey = normalizeLookup(state?.creator?.key);
  const requiredCreatorMethods = REQUIRED_CREATOR_PAYMENT_METHODS[creatorKey];
  if (requiredCreatorMethods?.length) {
    return PAYMENT_METHOD_DISPLAY_ORDER.filter((entry) => requiredCreatorMethods.includes(entry));
  }

  const creatorMethods = Array.isArray(state?.creator?.acceptedPayments)
    ? [...new Set(state.creator.acceptedPayments.filter((entry) => PAYMENT_METHOD_CONFIG[entry]))]
    : [];
  if (creatorMethods.length) {
    return PAYMENT_METHOD_DISPLAY_ORDER.filter((entry) => creatorMethods.includes(entry));
  }

  const methodsFromOverride = normalizeText(overrideMethodText)
    .split(/[|,\n]/)
    .map((entry) => resolvePaymentKey(entry))
    .filter((entry) => PAYMENT_METHOD_CONFIG[entry]);
  return PAYMENT_METHOD_DISPLAY_ORDER.filter((entry) => methodsFromOverride.includes(entry));
}

function buildPaymentPickerEmbed(state) {
  const resolvedMethods = resolveAllowedPaymentMethods(state, state.payment?.methodHint || "");
  const availableMethods = resolvedMethods.length
    ? resolvedMethods
    : Array.isArray(state.payment?.availableMethods)
      ? state.payment.availableMethods
      : [];
  const paymentMethodsText = ["robux", "paypal", "cashapp", "apple_pay", "giftcards", "trade"]
    .filter((methodKey) => availableMethods.includes(methodKey))
    .map((methodKey) => EDITABLE_TICKET_ORDER_FLOW_TEXT?.paymentMethodRows?.[methodKey])
    .filter(Boolean)
    .join("\n");
  const rawAmount = normalizeText(state.payment?.amount) || "N/A";
  const displayAmount = /^\d+(?:\.\d{1,2})?$/.test(rawAmount) ? `$${rawAmount}` : rawAmount;

  return buildThemeEmbed(
    TICKET_ORDER_FLOW_COPY.paymentPicker({
      paymentMethodsText,
      amount: displayAmount
    })
  );
}

function buildPaymentChosenEmbed(state, methodKey) {
  const templateValues = getPaymentMethodTemplateValues(methodKey, state);
  return buildThemeEmbed(
    TICKET_ORDER_FLOW_COPY.paymentChosen(methodKey, templateValues)
  );
}

function buildPaymentConfirmationEmbed(channelId, state) {
  const selectedMethod = state.payment?.selectedMethod;
  return buildThemeEmbed(
    TICKET_ORDER_FLOW_COPY.paymentConfirmationNeeded({
      channelMention: channelId ? `<#${channelId}>` : "unknown",
      methodLabel: selectedMethod ? formatPaymentMethodDisplay(selectedMethod) : "unknown",
      amount: state.payment?.amount || "N/A"
    })
  );
}

function getTicketOwnerId(channel, client) {
  const ticketMeta = client?.ticketMetaByChannel?.get?.(channel?.id) || null;
  if (ticketMeta?.openedByUserId) return ticketMeta.openedByUserId;
  const topicMatch = normalizeText(channel?.topic).match(/owner:(\d{17,20})/);
  return topicMatch?.[1] || null;
}

function getManagedCreatorFallback(channelId, client) {
  const ticketMeta = client?.ticketMetaByChannel?.get?.(channelId) || null;
  if (ticketMeta?.claimedByUserId) {
    const creatorByClaim = getCreatorByUserId(ticketMeta.claimedByUserId);
    if (creatorByClaim) return creatorByClaim;
  }

  const topic = normalizeText(client?.channels?.cache?.get?.(channelId)?.topic || "");
  const topicClaimMatch = topic.match(CLAIMED_TOPIC_REGEX);
  if (topicClaimMatch?.[1]) {
    const creatorByTopicClaim = getCreatorByUserId(topicClaimMatch[1]);
    if (creatorByTopicClaim) return creatorByTopicClaim;
  }

  return null;
}

function syncWorkflowCreatorFromClaim(client, channelId) {
  const state = getWorkflowState(client, channelId);
  if (!state) return null;

  const claimedCreator = getManagedCreatorFallback(channelId, client);
  if (!claimedCreator) return state;

  state.creator = claimedCreator;
  setWorkflowState(client, channelId, state);
  return state;
}

async function hydrateWorkflowCreatorFromClaim(client, guild, channel, state = null) {
  const currentState = state || getWorkflowState(client, channel?.id);
  if (!currentState || !channel?.id) return currentState;

  const immediateCreator = getManagedCreatorFallback(channel.id, client);
  if (immediateCreator) {
    currentState.creator = immediateCreator;
    setWorkflowState(client, channel.id, currentState);
    return currentState;
  }

  if (!channel?.messages?.fetch) {
    return currentState;
  }

  const messages = await channel.messages.fetch({ limit: 100 }).catch(() => null);
  if (!messages?.size) {
    return currentState;
  }

  const sortedMessages = [...messages.values()].sort(
    (left, right) => Number(right?.createdTimestamp || 0) - Number(left?.createdTimestamp || 0)
  );

  for (const message of sortedMessages) {
    const match = String(message.content || "").trim().match(CLAIM_MESSAGE_REGEX);
    if (!match?.[1]) continue;

    const historicalCreator = getCreatorByUserId(match[1]);
    if (!historicalCreator) continue;

    if (client?.ticketMetaByChannel instanceof Map) {
      const existingMeta = client.ticketMetaByChannel.get(channel.id) || {};
      client.ticketMetaByChannel.set(channel.id, {
        ...existingMeta,
        claimedByUserId: match[1],
        claimedByTag: existingMeta.claimedByTag || null,
        claimedAtMs: existingMeta.claimedAtMs || null
      });
    }

    currentState.creator = historicalCreator;
    setWorkflowState(client, channel.id, currentState);
    return currentState;
  }

  return currentState;
}

function createManualPaymentWorkflowState(client, channel, ticketType) {
  const normalizedTicketType = canonicalReviewTicketType(ticketType);
  const ownerId = getTicketOwnerId(channel, client) || null;
  const existingState = getWorkflowState(client, channel?.id);

  if (existingState) {
    return existingState;
  }

  const nextState = {
    channelId: channel?.id || null,
    ownerId,
    ticketType: normalizedTicketType,
    stage: "manual_payment_ready",
    creator: getManagedCreatorFallback(channel?.id, client) || null,
    itemsOrdered: null,
    detailsBlocks: [],
    promptMessageId: null,
    summaryMessageId: null,
    reviewMessageId: null,
    paymentPickerMessageId: null,
    paymentDetailMessageId: null,
    paymentConfirmMessageId: null,
    payment: null
  };

  if (channel?.id) {
    setWorkflowState(client, channel.id, nextState);
  }

  return nextState;
}

function getReviewClaimRequirement(member, client, channelId) {
  if (memberHasAdminRole(member)) {
    return { ok: true };
  }

  const ticketMeta = client?.ticketMetaByChannel?.get?.(channelId) || null;
  const claimedByUserId = normalizeText(ticketMeta?.claimedByUserId);
  if (!claimedByUserId) {
    return {
      ok: false,
      reason: "claim_required"
    };
  }

  if (claimedByUserId !== member?.id) {
    return {
      ok: false,
      reason: "claimed_by_other",
      claimedByUserId
    };
  }

  return { ok: true };
}

async function claimTicketSilentlyForReviewAccept(interaction, client) {
  if (!(client?.ticketMetaByChannel instanceof Map)) {
    client.ticketMetaByChannel = new Map();
  }

  const existingMeta = client.ticketMetaByChannel.get(interaction.channelId) || {};
  const claimedByUserId = normalizeText(existingMeta?.claimedByUserId);
  if (claimedByUserId) {
    if (claimedByUserId === interaction.user.id) {
      return {
        ok: true,
        autoClaimed: false,
        claimedByUserId
      };
    }

    if (getCreatorByUserId(claimedByUserId)) {
      return {
        ok: false,
        autoClaimed: false,
        claimedByUserId
      };
    }
  }

  client.ticketMetaByChannel.set(interaction.channelId, {
    ...existingMeta,
    claimedByUserId: interaction.user.id,
    claimedByTag: interaction.user.tag,
    claimedAtMs: Date.now()
  });

  if (typeof interaction.channel?.setTopic === "function") {
    const currentTopic = normalizeText(interaction.channel.topic);
    const claimMarker = `claimed:${interaction.user.id}`;
    const nextTopic = CLAIMED_TOPIC_REGEX.test(currentTopic)
      ? currentTopic.replace(CLAIMED_TOPIC_REGEX, claimMarker)
      : [currentTopic, claimMarker].filter(Boolean).join(" ").trim();

    if (nextTopic && nextTopic !== currentTopic) {
      await interaction.channel.setTopic(nextTopic.slice(0, 1024), "Ticket claimed from review accept").catch(() => null);
    }
  }

  await refreshTicketStatusPanel(client, interaction.guildId).catch(() => null);

  return {
    ok: true,
    autoClaimed: true,
    claimedByUserId: interaction.user.id
  };
}

function getPaymentQueuePingTargets(client, channelId, state) {
  const ticketMeta = client?.ticketMetaByChannel?.get?.(channelId) || null;
  const claimedByUserId = normalizeText(ticketMeta?.claimedByUserId);
  if (claimedByUserId) {
    return {
      content: `<@${claimedByUserId}>`,
      allowedMentions: {
        users: [claimedByUserId],
        roles: [],
        repliedUser: false
      }
    };
  }

  if (state?.creator?.userId) {
    return {
      content: `<@${state.creator.userId}>`,
      allowedMentions: {
        users: [state.creator.userId],
        roles: [],
        repliedUser: false
      }
    };
  }

  return ALERT_ROLE_ID
    ? {
        content: `<@&${ALERT_ROLE_ID}>`,
        allowedMentions: {
          users: [],
          roles: [ALERT_ROLE_ID],
          repliedUser: false
        }
      }
    : {
        content: "",
        allowedMentions: { users: [], roles: [], repliedUser: false }
      };
}

async function clearReviewButtons(channel, state) {
  if (!state?.reviewMessageId || !channel?.messages?.fetch) return;
  const reviewMessage = await channel.messages.fetch(state.reviewMessageId).catch(() => null);
  if (!reviewMessage) return;
  await reviewMessage.edit({ components: [] }).catch(() => null);
}

async function sendOrUpdatePromptMessage(client, channel, state) {
  const promptText = buildPromptEmbed(state);

  if (state.promptMessageId) {
    const existing = await channel.messages.fetch(state.promptMessageId).catch(() => null);
    if (existing) {
      await existing.edit({ content: promptText, embeds: [], components: [buildPromptButtons()] }).catch(() => null);
      return existing;
    }
  }

  const sent = await channel.send({
    content: promptText,
    components: [buildPromptButtons()]
  }).catch(() => null);

  if (sent && typeof client.registerInteractiveMessage === "function") {
    client.registerInteractiveMessage(sent);
  }
  return sent;
}

async function startManagedTicketWorkflow(client, channel, ticketType, ownerId) {
  if (!supportsManagedTicketType(ticketType) || !channel?.id) return null;

  const existing = getWorkflowState(client, channel.id);
  if (existing) return existing;

  const initialFormText =
    normalizeText(client?.ticketMetaByChannel?.get?.(channel.id)?.initialOrderFormText) ||
    (await extractInitialOrderFormTextFromChannel(channel, ticketType).catch(() => null)) ||
    null;

  const creatorFromInitial = initialFormText ? extractCreatorFromText(initialFormText) : null;
  const initialState = {
    channelId: channel.id,
    ownerId: ownerId || getTicketOwnerId(channel, client) || null,
    ticketType: normalizeLookup(ticketType),
    stage: "collecting_details",
    creator: creatorFromInitial || getManagedCreatorFallback(channel.id, client) || null,
    itemsOrdered: extractItemsOrderedFromText(initialFormText) || null,
    detailsBlocks: initialFormText ? [initialFormText] : [],
    promptMessageId: null,
    summaryMessageId: null,
    reviewMessageId: null,
    paymentPickerMessageId: null,
    paymentDetailMessageId: null,
    paymentConfirmMessageId: null,
    payment: null
  };

  setWorkflowState(client, channel.id, initialState);
  const promptMessage = await sendOrUpdatePromptMessage(client, channel, initialState);
  if (promptMessage) {
    initialState.promptMessageId = promptMessage.id;
    setWorkflowState(client, channel.id, initialState);
  }
  return initialState;
}

async function showFormatInChannel(channel, state) {
  const embed = buildFormatEmbed(state.ticketType, state.creator);
  return channel.send({ embeds: [embed] }).catch(() => null);
}

async function saveOrderDetailsFromMessage(client, message, state) {
  const creator = extractCreatorFromText(message.content) || state.creator || getManagedCreatorFallback(message.channelId, client) || null;
  let analysis = analyzeTicketFormSubmission(message.content, state.ticketType, state.formVariant);
  if (
    !analysis.shouldHandle &&
    ["ugc_services", "discord_services", "goodies_support"].includes(
      canonicalReviewTicketType(state.ticketType)
    ) &&
    normalizeText(state.formVariant) &&
    getNormalizedNonEmptyLines(message.content).length >= 2
  ) {
    analysis = {
      shouldHandle: true,
      ok: true,
      formVariant: state.formVariant,
      itemsOrdered: normalizeText(state.formVariant).replace(/_/g, " ")
    };
  }
  if (!analysis.shouldHandle) return false;

  state.creator = creator || state.creator || getManagedCreatorFallback(message.channelId, client) || null;
  state.itemsOrdered =
    extractItemsOrderedFromText(message.content) ||
    analysis.itemsOrdered ||
    state.itemsOrdered ||
    normalizeText(state.formVariant).replace(/_/g, " ") ||
    "N/A";
  state.detailsBlocks = [...(Array.isArray(state.detailsBlocks) ? state.detailsBlocks : []), normalizeText(message.content)];
  state.stage = "collecting_details";
  setWorkflowState(client, message.channelId, state);

  await message.channel.send({ embeds: [buildThemeEmbed(TICKET_ORDER_FLOW_COPY.detailsSaved)] }).catch(() => null);
  return true;
}

async function postOrUpdateSummary(client, channel, state) {
  const summaryEmbed = buildSummaryEmbed(state);
  if (state.summaryMessageId) {
    const existing = await channel.messages.fetch(state.summaryMessageId).catch(() => null);
    if (existing) {
      await existing.edit({ embeds: [summaryEmbed], components: [buildSummaryButtons()] }).catch(() => null);
      return existing;
    }
  }

  const sent = await channel.send({
    embeds: [summaryEmbed],
    components: [buildSummaryButtons()]
  }).catch(() => null);
  if (sent && typeof client.registerInteractiveMessage === "function") {
    client.registerInteractiveMessage(sent);
  }
  return sent;
}

async function findServiceVariantFromChannel(channel, layouts) {
  if (!channel?.messages?.fetch) return null;
  const recentMessages = await channel.messages.fetch({ limit: 25 }).catch(() => null);
  if (!recentMessages?.size) return null;

  for (const recentMessage of recentMessages.values()) {
    if (!recentMessage.author?.bot) continue;
    const searchableText = [
      normalizeForKeywordCheck(recentMessage.content || ""),
      ...(recentMessage.embeds || []).map((embed) => normalizeForKeywordCheck(embed?.description || ""))
    ].join("\n");
    for (const [variant, layout] of Object.entries(layouts || {})) {
      const normalizedLayout = normalizeForKeywordCheck(layout);
      if (normalizedLayout && searchableText.includes(normalizedLayout)) return variant;
    }
  }
  return null;
}

async function handleTicketFormSubmissionMessage(client, message, ticketType) {
  if (message.author?.bot || !message.guild || !message.channelId) return false;
  if (!supportsTicketFormReview(ticketType)) return false;

  const ownerId = getTicketOwnerId(message.channel, client);
  if (ownerId && message.author.id !== ownerId) return false;

  const existingState = getWorkflowState(client, message.channelId);
  if (
    existingState &&
    !["editing_details", "collecting_details"].includes(existingState.stage)
  ) {
    return false;
  }

  const canonicalType = canonicalReviewTicketType(ticketType);
  const ticketMeta = client?.ticketMetaByChannel?.get?.(message.channelId) || null;
  let storedFormVariant = existingState?.formVariant || null;
  if (!storedFormVariant && canonicalType === "ugc_services") {
    storedFormVariant = ticketMeta?.comsServiceVariant || null;
  }
  if (!storedFormVariant && canonicalType === "discord_services") {
    storedFormVariant = ticketMeta?.discordServiceVariant || null;
  }
  if (!storedFormVariant && canonicalType === "goodies_support") {
    storedFormVariant = ticketMeta?.supportServiceVariant || null;
  }
  if (!storedFormVariant) {
    const layouts = {
      ugc_services: COMS_SERVICE_LAYOUTS,
      discord_services: DISCORD_SERVICE_LAYOUTS,
      goodies_support: SUPPORT_SERVICE_LAYOUTS
    }[canonicalType];
    if (layouts) storedFormVariant = await findServiceVariantFromChannel(message.channel, layouts);
  }
  let analysis = analyzeTicketFormSubmission(message.content, ticketType, storedFormVariant);
  if (
    !analysis.shouldHandle &&
    ["ugc_services", "discord_services", "goodies_support"].includes(canonicalType) &&
    normalizeText(storedFormVariant) &&
    getNormalizedNonEmptyLines(message.content).length >= 2
  ) {
    analysis = {
      shouldHandle: true,
      ok: true,
      formVariant: storedFormVariant,
      itemsOrdered: normalizeText(storedFormVariant).replace(/_/g, " ")
    };
  }
  if (!analysis.shouldHandle) return false;
  if (storedFormVariant) analysis.formVariant = storedFormVariant;

  const isEditingCollectionStage = ["editing_details", "collecting_details"].includes(
    normalizeText(existingState?.stage)
  );

  const nextState = {
    channelId: message.channelId,
    ownerId: ownerId || message.author.id,
    ticketType: canonicalReviewTicketType(ticketType),
    formVariant: analysis.formVariant || storedFormVariant || null,
    stage: isEditingCollectionStage ? "collecting_details" : "awaiting_review",
    creator:
      buildManualCreator(analysis.creatorLabel) ||
      existingState?.creator ||
      getManagedCreatorFallback(message.channelId, client) ||
      null,
    itemsOrdered:
      analysis.itemsOrdered ||
      existingState?.itemsOrdered ||
      extractItemsOrderedFromText(message.content) ||
      normalizeText(storedFormVariant).replace(/_/g, " ") ||
      "N/A",
    detailsBlocks: [normalizeText(message.content)],
    promptMessageId: existingState?.promptMessageId || null,
    summaryMessageId: existingState?.summaryMessageId || null,
    reviewMessageId: existingState?.reviewMessageId || null,
    paymentPickerMessageId: existingState?.paymentPickerMessageId || null,
    paymentDetailMessageId: existingState?.paymentDetailMessageId || null,
    paymentConfirmMessageId: existingState?.paymentConfirmMessageId || null,
    payment: existingState?.payment || null
  };

  setWorkflowState(client, message.channelId, nextState);

  if (isEditingCollectionStage) {
    await message.channel.send({ embeds: [buildThemeEmbed(TICKET_ORDER_FLOW_COPY.detailsSaved)] }).catch(() => null);
    return true;
  }

  const reviewMessage = await postOrUpdateReviewRequest(client, message.channel, nextState);
  if (reviewMessage) {
    nextState.reviewMessageId = reviewMessage.id;
    setWorkflowState(client, message.channelId, nextState);
  }

  return true;
}

async function handleTicketOrderMessage(client, message, ticketFlow) {
  if (message.author?.bot || !message.guild || !message.channelId) return false;

  const ticketType = normalizeLookup(ticketFlow?.selectedForm || client?.ticketMetaByChannel?.get?.(message.channelId)?.ticketType || "");
  if (!supportsManagedTicketType(ticketType)) return false;

  const ownerId = getTicketOwnerId(message.channel, client);
  if (ownerId && message.author.id !== ownerId) return false;

  let state = getWorkflowState(client, message.channelId);
  if (!state) {
    if (normalizeLookup(ticketFlow?.stage) !== "order_collecting") {
      return false;
    }
    state = await startManagedTicketWorkflow(client, message.channel, ticketType, ownerId);
  }
  if (!state) return false;

  const trimmed = normalizeText(message.content);
  if (trimmed.toLowerCase() === ".order") {
    await showFormatInChannel(message.channel, state);
    return true;
  }

  if (!["collecting_details", "editing_details"].includes(state.stage)) {
    return false;
  }

  return saveOrderDetailsFromMessage(client, message, state);
}

async function handlePromptDone(interaction, client, state) {
  if (interaction.user.id !== state.ownerId) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.ownerOnly, flags: MessageFlags.Ephemeral });
    return true;
  }

  if (!Array.isArray(state.detailsBlocks)) state.detailsBlocks = [];
  if (!normalizeText(state.itemsOrdered)) state.itemsOrdered = "N/A";

  const summaryMessage = await postOrUpdateSummary(client, interaction.channel, state);
  if (summaryMessage) {
    state.summaryMessageId = summaryMessage.id;
  }
  state.stage = "summary_ready";
  setWorkflowState(client, interaction.channelId, state);

  await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.donePrompt, flags: MessageFlags.Ephemeral });
  return true;
}

async function handleSummaryDone(interaction, client, state) {
  if (interaction.user.id !== state.ownerId) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.ownerOnly, flags: MessageFlags.Ephemeral });
    return true;
  }

  if (canonicalReviewTicketType(state.ticketType) === "goodies_support") {
    await interaction.reply({ content: "Staff can help you here in your support ticket.", flags: MessageFlags.Ephemeral });
    return true;
  }

  const hadReviewMessage = Boolean(state.reviewMessageId);
  const sent = await postOrUpdateReviewRequest(client, interaction.channel, state);

  if (sent && typeof client.registerInteractiveMessage === "function") {
    client.registerInteractiveMessage(sent);
    state.reviewMessageId = sent.id;
  }

  state.stage = "awaiting_review";
  setWorkflowState(client, interaction.channelId, state);
  await interaction.message.edit({ components: [] }).catch(() => null);

  if (hadReviewMessage && sent?.id) {
    await replyToReviewRequest(sent, state).catch(() => null);
  }

  await interaction.reply({ content: "Sent your order for review.", flags: MessageFlags.Ephemeral });
  return true;
}

async function handleReviewAccept(interaction, client, state) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const member = interaction.member ?? (await interaction.guild.members.fetch(interaction.user.id).catch(() => null));
  const acceptingCreator = getCreatorByUserId(member?.id || interaction.user.id);
  if (!acceptingCreator) {
    await interaction.editReply({ content: TICKET_ORDER_FLOW_COPY.creatorOnly });
    return true;
  }

  const claimResult = await claimTicketSilentlyForReviewAccept(interaction, client);
  if (!claimResult.ok) {
    await interaction.editReply({
      content: TICKET_ORDER_FLOW_COPY.reviewClaimOwnedByOther(`<@${claimResult.claimedByUserId}>`)
    });
    return true;
  }
  const autoClaimed = claimResult.autoClaimed;

  state.creator = acceptingCreator;
  setWorkflowState(client, interaction.channelId, state);

  const claimRequirement = getReviewClaimRequirement(member, client, interaction.channelId);
  if (!claimRequirement.ok && claimRequirement.reason === "claimed_by_other") {
    await interaction.editReply({
      content: TICKET_ORDER_FLOW_COPY.reviewClaimOwnedByOther(`<@${claimRequirement.claimedByUserId}>`)
    });
    return true;
  }

  state.stage = "awaiting_payment_set";
  state.creator = state.creator || getManagedCreatorFallback(interaction.channelId, client) || null;
  setWorkflowState(client, interaction.channelId, state);

  await interaction.channel.send({
    content: `<@${state.ownerId}>`,
    embeds: [buildThemeEmbed(TICKET_ORDER_FLOW_COPY.reviewAccepted({ userMention: `<@${state.ownerId}>` }))],
    allowedMentions: { users: [state.ownerId] }
  }).catch(() => null);
  await clearReviewButtons(interaction.channel, state);

  await interaction.editReply({
    content: autoClaimed ? "You claimed this ticket and accepted the order." : "Order accepted."
  });
  return true;
}

async function handleReviewDeny(interaction, client, state) {
  const member = interaction.member ?? (await interaction.guild.members.fetch(interaction.user.id).catch(() => null));
  if (!canUseStaffControls(member, state, client, interaction.channelId)) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.staffOnly, flags: MessageFlags.Ephemeral });
    return true;
  }

  const claimRequirement = getReviewClaimRequirement(member, client, interaction.channelId);
  if (!claimRequirement.ok) {
    await interaction.reply({
      content:
        claimRequirement.reason === "claimed_by_other"
          ? TICKET_ORDER_FLOW_COPY.reviewClaimOwnedByOther(`<@${claimRequirement.claimedByUserId}>`)
          : TICKET_ORDER_FLOW_COPY.reviewClaimRequired,
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  await interaction.showModal(buildDenyReasonModal()).catch(() => null);
  return true;
}

async function handleDenyReasonModal(interaction, client, state) {
  const member = interaction.member ?? (await interaction.guild.members.fetch(interaction.user.id).catch(() => null));
  if (!canUseStaffControls(member, state, client, interaction.channelId)) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.staffOnly, flags: MessageFlags.Ephemeral });
    return true;
  }

  const claimRequirement = getReviewClaimRequirement(member, client, interaction.channelId);
  if (!claimRequirement.ok) {
    await interaction.reply({
      content:
        claimRequirement.reason === "claimed_by_other"
          ? TICKET_ORDER_FLOW_COPY.reviewClaimOwnedByOther(`<@${claimRequirement.claimedByUserId}>`)
          : TICKET_ORDER_FLOW_COPY.reviewClaimRequired,
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const reasonText = normalizeText(interaction.fields.getTextInputValue(MODAL_FIELD_IDS.denyReason));
  if (!reasonText) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.denyReasonRequired, flags: MessageFlags.Ephemeral });
    return true;
  }

  state.stage = "review_denied_choice";
  setWorkflowState(client, interaction.channelId, state);

  const sent = await interaction.channel
    .send({
      content: `<@${state.ownerId}>`,
      embeds: [buildThemeEmbed(TICKET_ORDER_FLOW_COPY.reviewDenied({ reasonText }))],
      components: [buildDenyButtons()],
      allowedMentions: { users: [state.ownerId] }
    })
    .catch(() => null);

  if (sent && typeof client.registerInteractiveMessage === "function") {
    client.registerInteractiveMessage(sent);
  }

  await clearReviewButtons(interaction.channel, state);
  await interaction.reply({ content: "Sent redo / wait options to the customer.", flags: MessageFlags.Ephemeral });
  return true;
}

async function handleDenyRedo(interaction, client, state) {
  if (interaction.user.id !== state.ownerId) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.ownerOnly, flags: MessageFlags.Ephemeral });
    return true;
  }

  state.stage = "editing_details";
  setWorkflowState(client, interaction.channelId, state);
  const promptMessage = await sendOrUpdatePromptMessage(client, interaction.channel, state);
  if (promptMessage) {
    state.promptMessageId = promptMessage.id;
    setWorkflowState(client, interaction.channelId, state);
  }
  await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.redoEnabled, flags: MessageFlags.Ephemeral });
  return true;
}

async function handleDenyWait(interaction, client, state) {
  if (interaction.user.id !== state.ownerId) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.ownerOnly, flags: MessageFlags.Ephemeral });
    return true;
  }

  state.stage = "awaiting_review";
  setWorkflowState(client, interaction.channelId, state);

  await interaction.channel.send({
    content: `<@${state.ownerId}>`,
    embeds: [buildThemeEmbed(TICKET_ORDER_FLOW_COPY.reviewDeniedWaiting({ userMention: `<@${state.ownerId}>` }))],
    allowedMentions: { users: [state.ownerId] }
  }).catch(() => null);

  await interaction.reply({ content: "Okay, staff can explain the changes now.", flags: MessageFlags.Ephemeral });
  return true;
}

async function handleAddMore(interaction, client, state) {
  if (interaction.user.id !== state.ownerId) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.ownerOnly, flags: MessageFlags.Ephemeral });
    return true;
  }

  state.stage = "editing_details";
  setWorkflowState(client, interaction.channelId, state);
  const promptMessage = await sendOrUpdatePromptMessage(client, interaction.channel, state);
  if (promptMessage) {
    state.promptMessageId = promptMessage.id;
    setWorkflowState(client, interaction.channelId, state);
  }
  await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.redoEnabled, flags: MessageFlags.Ephemeral });
  return true;
}

async function handlePaymentSelect(interaction, client) {
  if (interaction.customId !== PAYMENT_SELECT_ID) return false;

  let state = syncWorkflowCreatorFromClaim(client, interaction.channelId) || getWorkflowState(client, interaction.channelId);
  state = await hydrateWorkflowCreatorFromClaim(client, interaction.guild, interaction.channel, state);
  if (!state) return false;

  if (interaction.user.id !== state.ownerId) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.ownerOnly, flags: MessageFlags.Ephemeral });
    return true;
  }

  if (!state.payment?.availableMethods?.length) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.paymentNotReady, flags: MessageFlags.Ephemeral });
    return true;
  }

  if (state.payment?.selectedMethod) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.paymentAlreadyChosen, flags: MessageFlags.Ephemeral });
    return true;
  }

  const methodKey = normalizeLookup(interaction.values?.[0] || "");
  const currentlyAllowedMethods = resolveAllowedPaymentMethods(
    state,
    state.payment?.methodHint || ""
  );
  if (!PAYMENT_METHOD_CONFIG[methodKey] || !currentlyAllowedMethods.includes(methodKey)) {
    await interaction.reply({
      content: "That payment method is not offered by the creator who accepted this ticket.",
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  state.payment.selectedMethod = methodKey;
  state.payment.availableMethods = currentlyAllowedMethods;
  state.stage = "awaiting_payment_proof";
  setWorkflowState(client, interaction.channelId, state);

  await interaction.message
    .edit({
      embeds: [buildPaymentPickerEmbed(state)],
      components: [buildPaymentSelectRow(state.payment.availableMethods, true)]
    })
    .catch(() => null);

  const sent = await interaction.channel.send({
    embeds: [buildPaymentChosenEmbed(state, methodKey)],
    components: [buildPaidButton()]
  }).catch(() => null);

  if (sent && typeof client.registerInteractiveMessage === "function") {
    client.registerInteractiveMessage(sent);
    state.paymentDetailMessageId = sent.id;
    setWorkflowState(client, interaction.channelId, state);
  }

  await interaction.reply({ content: "Payment instructions sent below.", flags: MessageFlags.Ephemeral });
  return true;
}

async function handlePaid(interaction, client, state) {
  if (interaction.user.id !== state.ownerId) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.ownerOnly, flags: MessageFlags.Ephemeral });
    return true;
  }

  if (!state.payment?.selectedMethod) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.paymentNotReady, flags: MessageFlags.Ephemeral });
    return true;
  }

  state.stage = "payment_submitted";
  setWorkflowState(client, interaction.channelId, state);

  const queuePingTargets = getPaymentQueuePingTargets(client, interaction.channelId, state);

  const sent = await interaction.channel
    .send({
      content: queuePingTargets.content,
      embeds: [buildThemeEmbed(TICKET_ORDER_FLOW_COPY.paymentQueueAlert())],
      allowedMentions: queuePingTargets.allowedMentions
    })
    .catch(() => null);

  if (sent && typeof client.registerInteractiveMessage === "function") {
    client.registerInteractiveMessage(sent);
    state.paymentConfirmMessageId = sent.id;
    setWorkflowState(client, interaction.channelId, state);
  }

  await interaction.message.edit({ components: [] }).catch(() => null);

  await interaction.reply({ content: "Payment notice sent.", flags: MessageFlags.Ephemeral });
  return true;
}

async function handleConfirm(interaction, client, state) {
  const member = interaction.member ?? (await interaction.guild.members.fetch(interaction.user.id).catch(() => null));
  if (!canUseStaffControls(member, state, client, interaction.channelId)) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.staffOnly, flags: MessageFlags.Ephemeral });
    return true;
  }

  state.stage = "payment_confirmed";
  setWorkflowState(client, interaction.channelId, state);

  await interaction.channel.send({
    content: `<@${state.ownerId}>`,
    embeds: [buildThemeEmbed(TICKET_ORDER_FLOW_COPY.paymentConfirmed({ userMention: `<@${state.ownerId}>` }))],
    allowedMentions: { users: [state.ownerId] }
  }).catch(() => null);
  await interaction.message.edit({ components: [] }).catch(() => null);

  await interaction.reply({ content: "Payment confirmed.", flags: MessageFlags.Ephemeral });
  return true;
}

async function handleWorkflowButton(interaction, client) {
  const state = getWorkflowState(client, interaction.channelId);
  if (!state) return false;

  if (interaction.customId === BUTTON_IDS.format) {
    if (interaction.user.id !== state.ownerId) {
      await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.ownerOnly, flags: MessageFlags.Ephemeral });
      return true;
    }

    const refreshedPrompt = await sendOrUpdatePromptMessage(client, interaction.channel, state);
    if (refreshedPrompt && typeof client.registerInteractiveMessage === "function") {
      client.registerInteractiveMessage(refreshedPrompt);
    }
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.formatCommandReminder, flags: MessageFlags.Ephemeral });
    return true;
  }

  if (interaction.customId === BUTTON_IDS.promptDone) return handlePromptDone(interaction, client, state);
  if (interaction.customId === BUTTON_IDS.addMore) return handleAddMore(interaction, client, state);
  if (interaction.customId === BUTTON_IDS.summaryDone) return handleSummaryDone(interaction, client, state);
  if (interaction.customId === BUTTON_IDS.reviewAccept) return handleReviewAccept(interaction, client, state);
  if (interaction.customId === BUTTON_IDS.reviewDeny) return handleReviewDeny(interaction, client, state);
  if (interaction.customId === BUTTON_IDS.denyRedo) return handleDenyRedo(interaction, client, state);
  if (interaction.customId === BUTTON_IDS.denyWait) return handleDenyWait(interaction, client, state);
  if (interaction.customId === BUTTON_IDS.paid) return handlePaid(interaction, client, state);
  if (interaction.customId === BUTTON_IDS.confirm) return handleConfirm(interaction, client, state);

  return false;
}

async function handleWorkflowModal(interaction, client) {
  if (interaction.customId !== MODAL_IDS.denyReason) return false;

  const state = getWorkflowState(client, interaction.channelId);
  if (!state) return false;

  return handleDenyReasonModal(interaction, client, state);
}

async function sendPaymentPickerFromCommand(interaction, options = {}) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: "This command only works in a server.", flags: MessageFlags.Ephemeral });
    return false;
  }

  const fallbackTicketType =
    interaction.client?.ticketFlowByChannel?.get?.(interaction.channelId)?.selectedForm ||
    interaction.client?.ticketMetaByChannel?.get?.(interaction.channelId)?.ticketType ||
    "";
  let state = getWorkflowState(interaction.client, interaction.channelId);
  const stateTicketType = state?.ticketType || fallbackTicketType;

  if (!supportsPaymentWorkflowTicketType(stateTicketType)) {
    await interaction.reply({
      content: "Use this command inside an active order or goodies/support ticket.",
      flags: MessageFlags.Ephemeral
    });
    return false;
  }

  if (!state) {
    state = createManualPaymentWorkflowState(interaction.client, interaction.channel, stateTicketType);
  }
  state = syncWorkflowCreatorFromClaim(interaction.client, interaction.channelId) || state;
  state = await hydrateWorkflowCreatorFromClaim(interaction.client, interaction.guild, interaction.channel, state);

  const member = interaction.member ?? (await interaction.guild.members.fetch(interaction.user.id).catch(() => null));
  if (!canUseStaffControls(member, state, interaction.client, interaction.channelId)) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.staffOnly, flags: MessageFlags.Ephemeral });
    return false;
  }

  const acceptedCreator = getCreatorByUserId(state?.creator?.userId);
  if (!acceptedCreator) {
    await interaction.reply({
      content: "A configured creator must accept and claim this ticket before payment options can be posted.",
      flags: MessageFlags.Ephemeral
    });
    return false;
  }
  state.creator = acceptedCreator;

  const availableMethods = resolveAllowedPaymentMethods(state, options.methodText || "");
  if (!availableMethods.length) {
    await interaction.reply({ content: TICKET_ORDER_FLOW_COPY.invalidPaymentMethods, flags: MessageFlags.Ephemeral });
    return false;
  }

  const previousStage = state.stage;
  const previousPayment = state.payment;
  const previousPaymentPickerMessageId = state.paymentPickerMessageId;
  const nextPayment = {
    amount: normalizeText(options.amount) || "N/A",
    link: normalizeText(options.link) || null,
    methodHint: normalizeText(options.methodText) || null,
    availableMethods,
    selectedMethod: null,
    setByUserId: interaction.user.id
  };

  state.payment = nextPayment;
  const ownerId = isDiscordSnowflake(state.ownerId) ? normalizeText(state.ownerId) : null;
  const buildPickerPayload = (includeEmojis) => ({
    content: ownerId ? `<@${ownerId}>` : undefined,
    embeds: [buildPaymentPickerEmbed(state)],
    components: [buildPaymentSelectRow(availableMethods, false, includeEmojis)],
    allowedMentions: ownerId
      ? { parse: [], users: [ownerId], roles: [], repliedUser: false }
      : { parse: [], users: [], roles: [], repliedUser: false }
  });

  let sent = null;
  let primarySendError = null;
  try {
    sent = await interaction.channel.send(buildPickerPayload(true));
  } catch (error) {
    primarySendError = error;
    console.warn(
      "[PaymentPicker] Send with configured emojis failed; retrying without emojis:",
      error?.message || error
    );
  }

  if (!sent) {
    try {
      sent = await interaction.channel.send(buildPickerPayload(false));
    } catch (fallbackError) {
      console.error(
        "[PaymentPicker] Failed to post payment options:",
        fallbackError?.message || fallbackError,
        primarySendError?.message ? `(first attempt: ${primarySendError.message})` : ""
      );
    }
  }

  if (!sent) {
    state.stage = previousStage;
    state.payment = previousPayment;
    state.paymentPickerMessageId = previousPaymentPickerMessageId;
    setWorkflowState(interaction.client, interaction.channelId, state);
    await interaction.reply({
      content: TICKET_ORDER_FLOW_COPY.paymentPostFailed,
      flags: MessageFlags.Ephemeral
    });
    return false;
  }

  state.stage = "awaiting_payment_method";
  state.paymentPickerMessageId = sent.id;
  setWorkflowState(interaction.client, interaction.channelId, state);

  if (typeof interaction.client.registerInteractiveMessage === "function") {
    interaction.client.registerInteractiveMessage(sent);
  }

  await interaction.reply({
    content: TICKET_ORDER_FLOW_COPY.paymentPosted,
    flags: MessageFlags.Ephemeral
  });
  return true;
}

module.exports = {
  BUTTON_IDS,
  PAYMENT_SELECT_ID,
  buildPaymentChosenEmbed,
  buildPaymentPickerEmbed,
  buildPaymentSelectRow,
  clearWorkflowState,
  getConfiguredCreators,
  getCreatorByUserId,
  getWorkflowState,
  handlePaymentSelect,
  handleTicketFormSubmissionMessage,
  handleTicketOrderMessage,
  handleWorkflowButton,
  handleWorkflowModal,
  resolveAllowedPaymentMethods,
  sendPaymentPickerFromCommand,
  syncWorkflowCreatorFromClaim,
  startManagedTicketWorkflow,
  supportsManagedTicketType
};
