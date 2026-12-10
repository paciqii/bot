const path = require("node:path");
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags
} = require("discord.js");

const THEME_COLOR = 0xffedfa;
const MAX_DELETE_REPLY_SECONDS = 7 * 24 * 60 * 60;

function normalizeMatchMode(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (["exact", "starts_with", "ends_with"].includes(normalized)) return normalized;
  return "contains";
}

function matchesAutoResponse(sourceLower, rule) {
  const source = String(sourceLower || "").trim().toLowerCase();
  const trigger = String(rule?.triggerLower || rule?.trigger || "").trim().toLowerCase();
  if (!source || !trigger) return false;

  switch (normalizeMatchMode(rule?.matchMode)) {
    case "exact":
      return source === trigger;
    case "starts_with":
      return source.startsWith(trigger);
    case "ends_with":
      return source.endsWith(trigger);
    default:
      return source.includes(trigger);
  }
}

function getAutoResponseArguments(sourceText, rule) {
  const source = String(sourceText || "").trim();
  const sourceLower = source.toLowerCase();
  const trigger = String(rule?.trigger || "").trim();
  const triggerLower = trigger.toLowerCase();
  if (!source || !triggerLower) return [];

  const matchMode = normalizeMatchMode(rule?.matchMode);
  let remainder = "";
  if (matchMode === "starts_with") {
    remainder = source.slice(trigger.length);
  } else if (matchMode === "ends_with") {
    remainder = source.slice(0, Math.max(0, source.length - trigger.length));
  } else if (matchMode === "contains") {
    const index = sourceLower.indexOf(triggerLower);
    if (index >= 0) remainder = source.slice(index + trigger.length);
  }

  return remainder.trim().split(/\s+/).filter(Boolean);
}

function replaceRandomFunctions(input) {
  let output = String(input || "");
  output = output.replace(/\{choose:([^{}]+)\}/gi, (_match, valuesText) => {
    const values = String(valuesText).split("|").map((value) => value.trim()).filter(Boolean);
    if (!values.length) return "";
    return values[Math.floor(Math.random() * values.length)];
  });
  output = output.replace(/\{range:\s*(-?\d+)\s*-\s*(-?\d+)\s*\}/gi, (_match, minText, maxText) => {
    const first = Number.parseInt(minText, 10);
    const second = Number.parseInt(maxText, 10);
    const min = Math.min(first, second);
    const max = Math.max(first, second);
    return String(Math.floor(Math.random() * (max - min + 1)) + min);
  });
  return output;
}

function renderAutoResponseTemplate(template, message, rule, sourceText) {
  const args = getAutoResponseArguments(sourceText, rule);
  const guild = message.guild;
  const channel = message.channel;
  const user = message.author;
  const replacements = new Map([
    ["{user}", `<@${user.id}>`],
    ["{user_name}", user.username || user.displayName || "user"],
    ["{user_id}", user.id],
    ["{user_avatar}", user.displayAvatarURL?.({ size: 1024 }) || ""],
    ["{server}", guild?.name || "server"],
    ["{server_name}", guild?.name || "server"],
    ["{server_id}", guild?.id || ""],
    ["{server_icon}", guild?.iconURL?.({ size: 1024 }) || ""],
    ["{member_count}", String(guild?.memberCount || 0)],
    ["{channel}", channel?.id ? `<#${channel.id}>` : "channel"],
    ["{channel_name}", channel?.name || "channel"],
    ["{channel_id}", channel?.id || ""],
    ["{message}", String(message.content || "")],
    ["{message_content}", String(message.content || "")],
    ["{message_id}", message.id || ""],
    ["{message_link}", message.url || ""],
    ["{newline}", "\n"]
  ]);

  let output = replaceRandomFunctions(template);
  for (const [placeholder, value] of replacements) {
    output = output.split(placeholder).join(String(value));
  }

  output = output.replace(/\[\$(\d+)\+\]/g, (_match, numberText) => {
    const index = Number.parseInt(numberText, 10) - 1;
    return index >= 0 ? args.slice(index).join(" ") : "";
  });
  output = output.replace(/\[\$(\d+)\]/g, (_match, numberText) => {
    const index = Number.parseInt(numberText, 10) - 1;
    return index >= 0 ? args[index] || "" : "";
  });

  return output;
}

function getMentionIds(content, pattern) {
  return [...new Set(Array.from(String(content || "").matchAll(pattern), (match) => match[1]))];
}

function buildAllowedMentions(content, suppressMentions, triggeringUserId) {
  if (suppressMentions) {
    return { parse: [], roles: [], users: [], repliedUser: false };
  }

  const roleIds = getMentionIds(content, /<@&(\d{17,20})>/g).slice(0, 50);
  const userIds = getMentionIds(content, /<@!?(\d{17,20})>/g).slice(0, 50);
  if (triggeringUserId && content.includes(`<@${triggeringUserId}>`) && !userIds.includes(triggeringUserId)) {
    userIds.push(triggeringUserId);
  }
  return { parse: [], roles: roleIds, users: userIds, repliedUser: true };
}

function normalizeReactionEmoji(rawEmoji) {
  const value = String(rawEmoji || "").trim();
  if (!value) return null;
  const customMatch = value.match(/^<a?:[a-zA-Z0-9_]+:(\d{17,20})>$/);
  return customMatch ? customMatch[1] : value;
}

function buildLinkButton(rule) {
  const label = String(rule?.button?.label || "").trim();
  const url = String(rule?.button?.url || "").trim();
  if (!label || !/^https?:\/\//i.test(url)) return [];
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel(label.slice(0, 80)).setURL(url).setStyle(ButtonStyle.Link)
    )
  ];
}

function buildAutoResponsePayload(message, rule, sourceText) {
  const rendered = renderAutoResponseTemplate(rule.response, message, rule, sourceText).slice(0, 4000);
  const allowedMentions = buildAllowedMentions(rendered, rule.suppressMentions !== false, message.author.id);
  const payload = {
    allowedMentions,
    components: buildLinkButton(rule)
  };

  if (rule.silent) payload.flags = MessageFlags.SuppressNotifications;

  const mediaData = String(rule?.media?.data || "").trim();
  let mediaFilename = "";
  if (mediaData) {
    const mediaBuffer = Buffer.from(mediaData, "base64");
    mediaFilename = path.basename(String(rule?.media?.filename || "autoresponder-image.png")).slice(0, 200);
    if (mediaBuffer.length && mediaFilename) {
      payload.files = [new AttachmentBuilder(mediaBuffer, { name: mediaFilename })];
    }
  }

  if (rule.embed) {
    const embed = new EmbedBuilder().setColor(THEME_COLOR).setDescription(rendered || "\u200b");
    if (mediaFilename) embed.setImage(`attachment://${mediaFilename}`);
    payload.embeds = [embed];

    if (!rule.suppressMentions) {
      const pingIds = [
        ...getMentionIds(rendered, /<@&(\d{17,20})>/g).map((id) => `<@&${id}>`),
        ...getMentionIds(rendered, /<@!?(\d{17,20})>/g).map((id) => `<@${id}>`)
      ].slice(0, 50);
      if (pingIds.length) payload.content = [...new Set(pingIds)].join(" ");
    }
  } else {
    payload.content = rendered || "\u200b";
  }

  return payload;
}

function memberHasRole(message, roleId) {
  if (!roleId) return true;
  return Boolean(message.member?.roles?.cache?.has?.(roleId));
}

function isRuleAllowedForMessage(message, rule) {
  if (message.author?.id === message.client?.user?.id) return false;
  if (rule.ignoreBots !== false && message.author?.bot) return false;
  if (rule.channelId && rule.channelId !== message.channelId) return false;
  if (rule.requiredRoleId && !memberHasRole(message, rule.requiredRoleId)) return false;
  if (rule.ignoredRoleId && memberHasRole(message, rule.ignoredRoleId)) return false;
  return true;
}

function getCooldownKey(message, rule) {
  return `${message.guild.id}:${rule.triggerLower}:${message.author.id}`;
}

function isOnCooldown(client, message, rule) {
  const seconds = Math.max(0, Number(rule.cooldownSeconds || 0));
  if (!seconds) return false;
  if (!(client.autoResponseCooldowns instanceof Map)) client.autoResponseCooldowns = new Map();
  const key = getCooldownKey(message, rule);
  const expiresAt = Number(client.autoResponseCooldowns.get(key) || 0);
  if (expiresAt > Date.now()) return true;
  if (expiresAt) client.autoResponseCooldowns.delete(key);
  return false;
}

function startCooldown(client, message, rule) {
  const seconds = Math.max(0, Number(rule.cooldownSeconds || 0));
  if (!seconds) return;
  if (!(client.autoResponseCooldowns instanceof Map)) client.autoResponseCooldowns = new Map();
  client.autoResponseCooldowns.set(getCooldownKey(message, rule), Date.now() + seconds * 1000);
}

async function handleAutoResponseMessage(message, client, sourceText) {
  const guildRules = client.autoResponses?.get(message.guild?.id);
  const source = String(sourceText ?? message.content ?? "").trim();
  const sourceLower = source.toLowerCase();
  if (!guildRules?.size || !sourceLower) return false;

  const candidates = Array.from(guildRules.values())
    .filter((rule) => isRuleAllowedForMessage(message, rule) && matchesAutoResponse(sourceLower, rule))
    .sort((left, right) => {
      const leftExact = normalizeMatchMode(left.matchMode) === "exact" ? 1 : 0;
      const rightExact = normalizeMatchMode(right.matchMode) === "exact" ? 1 : 0;
      return rightExact - leftExact || String(right.trigger || "").length - String(left.trigger || "").length;
    });

  const rule = candidates[0];
  if (!rule || isOnCooldown(client, message, rule)) return false;

  const triggerReaction = normalizeReactionEmoji(rule.triggerReaction);
  if (triggerReaction) await message.react(triggerReaction).catch(() => null);

  const payload = buildAutoResponsePayload(message, rule, source);
  const sentMessage = rule.replyToMessage
    ? await message.reply(payload).catch(() => null)
    : await message.channel.send(payload).catch(() => null);
  if (!sentMessage) return false;

  startCooldown(client, message, rule);

  const replyReaction = normalizeReactionEmoji(rule.replyReaction);
  if (replyReaction) await sentMessage.react(replyReaction).catch(() => null);

  const deleteAfterSeconds = Math.min(
    MAX_DELETE_REPLY_SECONDS,
    Math.max(0, Number(rule.deleteReplySeconds || 0))
  );
  if (deleteAfterSeconds) {
    setTimeout(() => sentMessage.delete().catch(() => null), deleteAfterSeconds * 1000);
  }

  if (rule.deleteTrigger) await message.delete().catch(() => null);
  return true;
}

module.exports = {
  buildAutoResponsePayload,
  handleAutoResponseMessage,
  matchesAutoResponse,
  normalizeMatchMode,
  renderAutoResponseTemplate
};
