const LEGACY_ORDER_TICKET_NAME_REGEX = /^order-(\d+)$/i;
const LEGACY_CATEGORY_TICKET_NAME_REGEX = /^(.+?)﹒୨୧﹒(comm|item|purchase|help)﹒୨୧﹒(\d+)$/i;
const CURRENT_CATEGORY_TICKET_NAME_REGEX = /^◞♡﹒꒱﹒(.+?)﹒(comm|item|purchase|help)﹒(\d+)$/i;
const MAX_CHANNEL_NAME_LENGTH = 100;
const DEFAULT_COUNTER_PAD_LENGTH = 4;
const CURRENT_TICKET_NAME_PREFIX = "◞♡﹒꒱﹒";

const TICKET_NAME_PART_BY_TYPE = Object.freeze({
  ugc: "comm",
  item: "item",
  support: "help",
  ugc_services: "comm",
  discord_services: "purchase",
  goodies_support: "help"
});

const TICKET_TYPE_BY_NAME_PART = Object.freeze({
  comm: "ugc_services",
  item: "discord_services",
  purchase: "discord_services",
  help: "goodies_support"
});

function normalizeTicketUsernameFragment(rawValue) {
  const normalized = String(rawValue || "")
    .trim()
    .toLowerCase()
    .normalize("NFKC")
    .replace(/\s+/gu, "-")
    .replace(/[^\p{L}\p{N}._-]+/gu, "")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");

  return normalized || "user";
}

function getTicketNamePartByType(ticketType) {
  const normalizedType = String(ticketType || "").trim().toLowerCase();
  return TICKET_NAME_PART_BY_TYPE[normalizedType] || TICKET_NAME_PART_BY_TYPE.ugc;
}

function getTicketTypeByNamePart(namePart) {
  const normalizedPart = String(namePart || "").trim().toLowerCase();
  return TICKET_TYPE_BY_NAME_PART[normalizedPart] || null;
}

function getTicketCounterScope(ticketType) {
  return `ticket_category:${getTicketNamePartByType(ticketType)}`;
}

function parseTicketChannelName(channelName) {
  const safeName = String(channelName || "").trim();
  if (!safeName) return null;

  const legacyMatch = safeName.match(LEGACY_ORDER_TICKET_NAME_REGEX);
  if (legacyMatch?.[1]) {
    const number = Number.parseInt(legacyMatch[1], 10);
    if (!Number.isSafeInteger(number) || number < 1) return null;

    return {
      format: "legacy",
      number,
      usernameFragment: null,
      namePart: null,
      ticketType: null
    };
  }

  const matchedCategoryTicket =
    safeName.match(CURRENT_CATEGORY_TICKET_NAME_REGEX) || safeName.match(LEGACY_CATEGORY_TICKET_NAME_REGEX);
  if (!matchedCategoryTicket?.[1] || !matchedCategoryTicket?.[2] || !matchedCategoryTicket?.[3]) {
    return null;
  }

  const number = Number.parseInt(matchedCategoryTicket[3], 10);
  if (!Number.isSafeInteger(number) || number < 1) return null;

  const namePart = String(matchedCategoryTicket[2]).trim().toLowerCase();

  return {
    format: "category",
    number,
    usernameFragment: String(matchedCategoryTicket[1]).trim() || null,
    namePart,
    ticketType: getTicketTypeByNamePart(namePart)
  };
}

function isRecognizedTicketChannelName(channelName) {
  return Boolean(parseTicketChannelName(channelName));
}

function extractTicketSequenceNumberFromName(channelName, ticketType = null) {
  const parsed = parseTicketChannelName(channelName);
  if (!parsed) return 0;

  if (parsed.format === "legacy") {
    return parsed.number;
  }

  if (ticketType) {
    const expectedNamePart = getTicketNamePartByType(ticketType);
    if (parsed.namePart !== expectedNamePart) {
      return 0;
    }
  }

  return parsed.number;
}

function buildCategoryTicketChannelName({ rawUsername, ticketType, ticketNumber, counterPadLength = DEFAULT_COUNTER_PAD_LENGTH }) {
  const safeNamePart = getTicketNamePartByType(ticketType);
  const safeNumber = Number.isSafeInteger(Number.parseInt(ticketNumber, 10))
    ? Math.max(1, Number.parseInt(ticketNumber, 10))
    : 1;
  const safePadLength =
    Number.isSafeInteger(Number.parseInt(counterPadLength, 10)) && Number.parseInt(counterPadLength, 10) > 0
      ? Number.parseInt(counterPadLength, 10)
      : DEFAULT_COUNTER_PAD_LENGTH;
  const suffix = `﹒${safeNamePart}﹒${String(safeNumber).padStart(safePadLength, "0")}`;
  const maxUsernameLength = Math.max(1, MAX_CHANNEL_NAME_LENGTH - CURRENT_TICKET_NAME_PREFIX.length - suffix.length);
  const usernameFragment = normalizeTicketUsernameFragment(rawUsername).slice(0, maxUsernameLength) || "user";

  return `${CURRENT_TICKET_NAME_PREFIX}${usernameFragment}${suffix}`;
}

module.exports = {
  buildCategoryTicketChannelName,
  extractTicketSequenceNumberFromName,
  getTicketCounterScope,
  getTicketNamePartByType,
  getTicketTypeByNamePart,
  isRecognizedTicketChannelName,
  parseTicketChannelName
};
