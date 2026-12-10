function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeAlias(value) {
  return normalizeText(value).toLowerCase();
}

function parseNonNegativeInteger(value, fallback = 0) {
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

const CREATOR_DEFINITIONS = Object.freeze([
  {
    key: "creator_a",
    envPrefix: "CREATOR_A",
    fallbackLabel: "creator a",
    fallbackUserId: "1424058746706985071",
    legacyCounterKeys: ["riri"]
  },
  {
    key: "creator_b",
    envPrefix: "CREATOR_B",
    fallbackLabel: "creator b",
    fallbackUserId: null,
    legacyCounterKeys: []
  }
]);

function getConfiguredCreatorIdentities() {
  return CREATOR_DEFINITIONS.map((definition) => {
    const label = normalizeText(process.env[`${definition.envPrefix}_NAME`]) || definition.fallbackLabel;
    const userId =
      normalizeText(process.env[`${definition.envPrefix}_USER_ID`]) || definition.fallbackUserId || null;

    return {
      ...definition,
      label,
      userId,
      aliases: [...new Set([definition.key, label].map(normalizeAlias).filter(Boolean))],
      initialVouchCount: parseNonNegativeInteger(
        process.env[`${definition.envPrefix}_VOUCH_COUNT`],
        0
      )
    };
  }).filter((creator) => /^\d{17,20}$/.test(creator.userId || ""));
}

function getConfiguredCreatorIdentityByUserId(userId) {
  const normalizedUserId = normalizeText(userId);
  return getConfiguredCreatorIdentities().find((creator) => creator.userId === normalizedUserId) || null;
}

module.exports = {
  CREATOR_DEFINITIONS,
  getConfiguredCreatorIdentities,
  getConfiguredCreatorIdentityByUserId,
  parseNonNegativeInteger
};
