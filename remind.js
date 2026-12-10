const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { getTicketOwnerId, isTicketLikeChannel } = require("../utils/vouchRouting");
const { SERVER_CONFIG } = require("../config/server");

const THEME_COLOR = 0xffedfa;
const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;
const SELLER_ROLE_ID = SERVER_CONFIG.roles.seller;
const TICKET_CONTROL_ROLE_IDS = SERVER_CONFIG.roles.ticketControl;
const ONE_HOUR_MS = 60 * 60 * 1000;

function interactionMemberHasRole(interaction, roleId) {
  const memberRoles = interaction?.member?.roles;
  if (!memberRoles || !roleId) return false;
  if (Array.isArray(memberRoles)) return memberRoles.includes(roleId);
  if (memberRoles.cache?.has) return memberRoles.cache.has(roleId);
  return false;
}

function canUseTicketControls(interaction) {
  return TICKET_CONTROL_ROLE_IDS.some((roleId) => interactionMemberHasRole(interaction, roleId));
}

function buildReminderEmbed(hoursAgo) {
  const safeHours = Math.max(1, Number.parseInt(hoursAgo, 10) || 1);
  const hourLabel = safeHours === 1 ? "hour" : "hours";

  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      EMBED_COPY.commands.remind.inactivityNotice({
        hoursText: String(safeHours),
        hourLabel
      })
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

async function findLatestTicketOwnerReplyTimestamp(channel, ownerId) {
  if (!channel?.messages?.fetch || !ownerId) return null;

  let before = null;
  let remaining = 200;

  while (remaining > 0) {
    const batch = await channel.messages
      .fetch({ limit: Math.min(100, remaining), before })
      .catch(() => null);
    if (!batch?.size) break;

    const ownerMessage = batch.find((message) => !message.author?.bot && message.author?.id === ownerId) || null;
    if (ownerMessage?.createdTimestamp) {
      return Number(ownerMessage.createdTimestamp) || null;
    }

    const oldestMessage = batch.last();
    if (!oldestMessage?.id || batch.size < Math.min(100, remaining)) break;

    before = oldestMessage.id;
    remaining -= batch.size;
  }

  return null;
}

function calculateHoursSince(timestampMs) {
  const safeTimestamp = Number.parseInt(timestampMs, 10);
  if (!Number.isSafeInteger(safeTimestamp) || safeTimestamp <= 0) return 1;

  const deltaMs = Math.max(0, Date.now() - safeTimestamp);
  return Math.max(1, Math.ceil(deltaMs / ONE_HOUR_MS));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.remind.name)
    .setDescription(COMMAND_META.remind.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.remind.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!isTicketLikeChannel(interaction.client, interaction.channel)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.remind.ticketOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!canUseTicketControls(interaction)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.remind.staffOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const ticketOwnerId = getTicketOwnerId(interaction.client, interaction.channel);
    if (!ticketOwnerId) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.remind.ownerMissing,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const latestOwnerReplyAtMs =
      (await findLatestTicketOwnerReplyTimestamp(interaction.channel, ticketOwnerId).catch(() => null)) ||
      Number(interaction.client?.ticketMetaByChannel?.get?.(interaction.channelId)?.openedAtMs || 0) ||
      Number(interaction.channel?.createdTimestamp || 0) ||
      Date.now();

    const hoursAgo = calculateHoursSince(latestOwnerReplyAtMs);

    await interaction.reply({
      content: `<@${ticketOwnerId}>`,
      embeds: [buildReminderEmbed(hoursAgo)],
      allowedMentions: { users: [ticketOwnerId], roles: [], repliedUser: false }
    });
  }
};
