const DISCORD_ENTITY_REGEX = /<[^>\r\n]+>/gu;
const ALPHANUMERIC_REGEX = /[\p{L}\p{N}]/gu;

function countAlphanumericCharacters(value) {
  const text = String(value || "")
    .normalize("NFKC")
    .replace(DISCORD_ENTITY_REGEX, " ");
  return Array.from(text.matchAll(ALPHANUMERIC_REGEX)).length;
}

function hasMeaningfulText(value, { minimumAlphanumericCharacters = 1 } = {}) {
  const minimum = Math.max(1, Number.parseInt(minimumAlphanumericCharacters, 10) || 1);
  return countAlphanumericCharacters(value) >= minimum;
}

module.exports = {
  countAlphanumericCharacters,
  hasMeaningfulText
};
