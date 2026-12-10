const MINUTE_MS = 60 * 1000;

function parseDurationMs(rawValue) {
  const input = String(rawValue || "").trim().toLowerCase();
  if (!input) return null;

  if (/^\d+$/.test(input)) {
    const minutes = Number.parseInt(input, 10);
    if (!Number.isFinite(minutes) || minutes <= 0) return null;
    return minutes * MINUTE_MS;
  }

  const unitMs = {
    d: 24 * 60 * MINUTE_MS,
    h: 60 * MINUTE_MS,
    m: MINUTE_MS,
    s: 1000
  };

  const tokenRegex = /(\d+)\s*(d|h|m|s)/g;
  let totalMs = 0;
  let tokenMatch = tokenRegex.exec(input);

  while (tokenMatch) {
    const amount = Number.parseInt(tokenMatch[1], 10);
    const unit = tokenMatch[2];
    if (!Number.isFinite(amount) || amount <= 0) return null;
    totalMs += amount * unitMs[unit];
    tokenMatch = tokenRegex.exec(input);
  }

  const leftover = input.replace(tokenRegex, "").replace(/\s+/g, "");
  if (leftover || totalMs <= 0) return null;

  return totalMs;
}

function parseWhenToMs(rawValue, nowMs = Date.now()) {
  const input = String(rawValue || "").trim();
  if (!input) return null;

  const relativeMs = parseDurationMs(input);
  if (relativeMs) {
    return nowMs + relativeMs;
  }

  const absoluteMs = Date.parse(input);
  if (!Number.isFinite(absoluteMs)) return null;
  return absoluteMs;
}

module.exports = {
  parseDurationMs,
  parseWhenToMs
};
