const {
  SlashCommandBuilder,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags
} = require("discord.js");
const { deleteTicketTosAcceptance } = require("../services/stateStore");
const { isRecognizedTicketChannelName } = require("../utils/ticketNaming");
const {
  COMMAND_META,
  EMBED_COPY,
  PLAIN_TEXT_COPY,
  TICKET_TOS_TEXT,
  TICKET_ACCEPT_REMINDER_TEXT
} = require("../constants/editableContent");

const TICKET_TOS_ACCEPT_BUTTON_ID = "ticket:accept_tos";
const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.threadTicketConfig.error(message));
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

function buildTicketTosEmbed(guildIcon = null) {
  const embed = new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(TICKET_TOS_TEXT)
    .setFooter({ text: EMBED_COPY.shared.footers.default });

  if (guildIcon) {
    embed.setThumbnail(guildIcon);
  }

  return embed;
}

function buildTicketReminderEmbed(guildIcon = null) {
  const embed = new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(TICKET_ACCEPT_REMINDER_TEXT)
    .setFooter({ text: EMBED_COPY.shared.footers.default });

  if (guildIcon) {
    embed.setThumbnail(guildIcon);
  }

  return embed;
}

function buildTicketTosRow(includeEmoji = true) {
  const ticketTosButton = PLAIN_TEXT_COPY.core.ticketTosButton || {};
  const button = new ButtonBuilder()
    .setCustomId(TICKET_TOS_ACCEPT_BUTTON_ID)
    .setLabel(String(ticketTosButton.label || "accept").trim() || "accept")
    .setStyle(ButtonStyle.Secondary);

  if (includeEmoji) {
    const emoji = resolveConfiguredComponentEmoji(ticketTosButton.emoji);
    if (emoji) {
      button.setEmoji(emoji);
    }
  }

  return new ActionRowBuilder().addComponents(button);
}

async function sendTicketTosPrompt(channel, guildIcon = null, ownerId = null) {
  try {
    return await channel.send({
      content: TICKET_ACCEPT_REMINDER_TEXT,
      components: [buildTicketTosRow(true)],
      allowedMentions: { parse: [], users: [], roles: [], repliedUser: false }
    });
  } catch (error) {
    console.warn("[TicketTosCommand] Failed to send TOS prompt with configured emoji:", error?.rawError || error?.message || error);
  }

  try {
    return await channel.send({
      content: TICKET_ACCEPT_REMINDER_TEXT,
      components: [buildTicketTosRow(false)],
      allowedMentions: { parse: [], users: [], roles: [], repliedUser: false }
    });
  } catch (error) {
    console.warn("[TicketTosCommand] Failed to send TOS prompt without emoji:", error?.rawError || error?.message || error);
    return null;
  }
}

function getTargetTicketChannel(interaction) {
  return interaction.options.getChannel("channel") || interaction.channel;
}

function isTicketLikeChannel(interaction, channel) {
  if (!channel) return false;

  const ticketMeta = interaction.client.ticketMetaByChannel?.get?.(channel.id) || null;
  const looksLikeTicketName = isRecognizedTicketChannelName(channel?.name);
  const hasOwnerTopic = /owner:\d{17,20}/.test(String(channel.topic || ""));

  if (channel.type === ChannelType.GuildText) {
    return Boolean(ticketMeta) || looksLikeTicketName || hasOwnerTopic;
  }

  if (channel.isThread?.()) {
    return Boolean(ticketMeta?.ticketKind === "thread") || looksLikeTicketName;
  }

  return false;
}

function getTicketOwnerId(client, channel) {
  const ticketMeta = client.ticketMetaByChannel?.get?.(channel?.id) || null;
  if (ticketMeta?.openedByUserId) return ticketMeta.openedByUserId;

  const ownerMatch = String(channel?.topic || "").match(/owner:(\d{17,20})/);
  if (ownerMatch?.[1]) return ownerMatch[1];

  if (channel?.isThread?.() && channel.ownerId && channel.ownerId !== client.user?.id) {
    return channel.ownerId;
  }

  return null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.ticketTos.name)
    .setDescription(COMMAND_META.ticketTos.description)
    .addChannelOption((option) =>
      option
        .setName(COMMAND_META.ticketTos.options.channel.name)
        .setDescription(COMMAND_META.ticketTos.options.channel.description)
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketTos.inGuildOnly)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetChannel = getTargetTicketChannel(interaction);
    if (!isTicketLikeChannel(interaction, targetChannel)) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketTos.invalidTicketChannel)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const existingFlow = interaction.client.ticketFlowByChannel?.get?.(targetChannel.id) || null;
    const ownerId = getTicketOwnerId(interaction.client, targetChannel);
    const selectedForm =
      String(existingFlow?.selectedForm || interaction.client.ticketMetaByChannel?.get?.(targetChannel.id)?.ticketType || "")
        .trim()
        .toLowerCase() || null;

    if (!(interaction.client.ticketFlowByChannel instanceof Map)) {
      interaction.client.ticketFlowByChannel = new Map();
    }
    if (!(interaction.client.ticketTosAcceptedChannels instanceof Set)) {
      interaction.client.ticketTosAcceptedChannels = new Set();
    }
    if (!(interaction.client.tosProcessedChannels instanceof Set)) {
      interaction.client.tosProcessedChannels = new Set();
    }

    interaction.client.ticketFlowByChannel.set(targetChannel.id, {
      stage: "waiting_tos",
      ownerId: ownerId || null,
      selectedForm
    });
    interaction.client.ticketTosAcceptedChannels.delete(targetChannel.id);
    interaction.client.tosProcessedChannels.delete(targetChannel.id);
    await deleteTicketTosAcceptance(targetChannel.id).catch(() => null);

    const guildIcon = interaction.guild.iconURL({ extension: "png", size: 256 });
    await targetChannel.send({ embeds: [buildTicketTosEmbed(guildIcon)] }).catch(() => null);
    const sentPrompt = await sendTicketTosPrompt(targetChannel, guildIcon, ownerId);
    if (!sentPrompt) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketTos.sendFailed)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (typeof interaction.client.registerInteractiveMessage === "function") {
      interaction.client.registerInteractiveMessage(sentPrompt);
    }

    await interaction.reply({
      content: ownerId
        ? PLAIN_TEXT_COPY.commands.ticketTos.sent(targetChannel)
        : PLAIN_TEXT_COPY.commands.ticketTos.sentNoPing(targetChannel),
      flags: MessageFlags.Ephemeral
    });
  }
};
