const {
  SlashCommandBuilder,
  EmbedBuilder,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const CLAIM_EVENT_BUTTON_ID = "claimevent:claim";
const CLAIM_BUTTON_EMOJI = { id: "1480928820637859970", name: "clingfy_dns" };

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.claimEvent.error(message));
}

function buildClaimEventEmbed({ reward, hostId, details, imageUrl }) {
  const extraDetails = String(details || "").trim();

  const embed = new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.claimEvent.event({ reward, hostId, details: extraDetails }))
    .setFooter({ text: EMBED_COPY.shared.footers.default });

  if (imageUrl) embed.setImage(imageUrl);
  return embed;
}

function buildClaimedEmbed({ reward, winnerId, hostId, imageUrl }) {
  const embed = new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.claimEvent.claimed({ reward, winnerId, hostId }))
    .setFooter({ text: EMBED_COPY.shared.footers.default });

  if (imageUrl) embed.setImage(imageUrl);
  return embed;
}

function buildClaimButton({ disabled = false } = {}) {
  return new ButtonBuilder()
    .setCustomId(CLAIM_EVENT_BUTTON_ID)
    .setEmoji(CLAIM_BUTTON_EMOJI)
    .setLabel(
      disabled
        ? PLAIN_TEXT_COPY.commands.claimEvent.buttons.claimed
        : PLAIN_TEXT_COPY.commands.claimEvent.buttons.claim
    )
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(Boolean(disabled));
}

function buildClaimComponents({ disabled = false } = {}) {
  return [new ActionRowBuilder().addComponents(buildClaimButton({ disabled }))];
}

function ensureClaimEventState(client) {
  if (!(client.claimEventStore instanceof Map)) {
    client.claimEventStore = new Map();
  }
  if (!(client.claimEventLocks instanceof Set)) {
    client.claimEventLocks = new Set();
  }
}

function isImageAttachment(attachment) {
  if (!attachment?.url) return false;
  if (attachment.contentType) return attachment.contentType.startsWith("image/");
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(attachment.url);
}

function parseRewardFromMessage(message) {
  const description = String(message?.embeds?.[0]?.description || "");
  const boldMatch = description.match(/reward:\s*\*\*([^\n*]+)\*\*/i);
  if (boldMatch?.[1]) return boldMatch[1].trim();

  const lineMatch = description.match(/reward:\s*([^\n]+)/i);
  if (lineMatch?.[1]) return lineMatch[1].trim();

  return "mystery reward";
}

function buildDisabledComponentsFromMessage(message) {
  if (!Array.isArray(message?.components) || message.components.length === 0) {
    return buildClaimComponents({ disabled: true });
  }

  const rows = [];
  for (const row of message.components) {
    const nextRow = new ActionRowBuilder();
    for (const component of row.components || []) {
      const nextButton = ButtonBuilder.from(component);
      if (String(component.customId || "") === CLAIM_EVENT_BUTTON_ID) {
        nextButton
          .setDisabled(true)
          .setLabel(PLAIN_TEXT_COPY.commands.claimEvent.buttons.claimed)
          .setStyle(ButtonStyle.Secondary);
      }
      nextRow.addComponents(nextButton);
    }
    rows.push(nextRow);
  }

  return rows;
}

module.exports = {
  CLAIM_EVENT_BUTTON_ID,

  data: new SlashCommandBuilder()
    .setName(COMMAND_META.claimEvent.name)
    .setDescription(COMMAND_META.claimEvent.description)
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.claimEvent.options.reward.name)
        .setDescription(COMMAND_META.claimEvent.options.reward.description)
        .setRequired(true)
        .setMaxLength(120)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.claimEvent.options.details.name)
        .setDescription(COMMAND_META.claimEvent.options.details.description)
        .setRequired(false)
        .setMaxLength(500)
    )
    .addAttachmentOption((option) =>
      option
        .setName(COMMAND_META.claimEvent.options.image.name)
        .setDescription(COMMAND_META.claimEvent.options.image.description)
        .setRequired(false)
    )
    .addChannelOption((option) =>
      option
        .setName(COMMAND_META.claimEvent.options.channel.name)
        .setDescription(COMMAND_META.claimEvent.options.channel.description)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const reward = String(interaction.options.getString("reward", true) || "").trim();
    const details = String(interaction.options.getString("details") || "").trim();
    const imageAttachment = interaction.options.getAttachment("image");
    const targetChannel = interaction.options.getChannel("channel") || interaction.channel;

    if (!targetChannel?.isTextBased?.()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Please pick a valid text channel.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (imageAttachment && !isImageAttachment(imageAttachment)) {
      await interaction.reply({
        embeds: [buildErrorEmbed("`image` must be a real image attachment.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const imageUrl = imageAttachment?.url || null;
    const eventEmbed = buildClaimEventEmbed({
      reward,
      hostId: interaction.user.id,
      details,
      imageUrl
    });

    const sent = await targetChannel
      .send({
        embeds: [eventEmbed],
        components: buildClaimComponents({ disabled: false })
      })
      .catch(() => null);

    if (!sent) {
      await interaction.reply({
        embeds: [buildErrorEmbed("I couldn't post the claimevent in that channel.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    ensureClaimEventState(interaction.client);
    interaction.client.claimEventStore.set(sent.id, {
      reward,
      hostId: interaction.user.id,
      imageUrl,
      claimedByUserId: null,
      claimedAtMs: null
    });

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(THEME_COLOR)
          .setDescription(EMBED_COPY.commands.claimEvent.posted(targetChannel, reward))
          .setFooter({ text: EMBED_COPY.shared.footers.default })
      ],
      flags: MessageFlags.Ephemeral
    });
  },

  async handleClaimEventButton(interaction, client) {
    if (String(interaction.customId || "") !== CLAIM_EVENT_BUTTON_ID) return false;

    ensureClaimEventState(client);

    const messageId = String(interaction.message?.id || "").trim();
    if (!messageId) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This claim button is invalid.")],
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (client.claimEventLocks.has(messageId)) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This event is being claimed right now. Try again in a second.")],
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    client.claimEventLocks.add(messageId);

    try {
      const latestMessage = await interaction.channel.messages.fetch(messageId).catch(() => interaction.message);
      const currentState = client.claimEventStore.get(messageId) || {
        reward: parseRewardFromMessage(latestMessage),
        hostId: null,
        imageUrl: latestMessage?.embeds?.[0]?.image?.url || null,
        claimedByUserId: null,
        claimedAtMs: null
      };

      const alreadyDisabled = latestMessage.components?.some((row) =>
        row.components?.some(
          (component) => String(component.customId || "") === CLAIM_EVENT_BUTTON_ID && component.disabled
        )
      );

      if (alreadyDisabled || currentState.claimedByUserId) {
        const claimedByText = currentState.claimedByUserId ? `<@${currentState.claimedByUserId}>` : "someone";
        await interaction.reply({
          embeds: [buildErrorEmbed(`This event was already claimed by ${claimedByText}.`)],
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      currentState.claimedByUserId = interaction.user.id;
      currentState.claimedAtMs = Date.now();
      client.claimEventStore.set(messageId, currentState);

      const claimedEmbed = buildClaimedEmbed({
        reward: currentState.reward,
        winnerId: interaction.user.id,
        hostId: currentState.hostId,
        imageUrl: currentState.imageUrl
      });

      await interaction.update({
        embeds: latestMessage.embeds?.length ? latestMessage.embeds : interaction.message.embeds,
        components: buildDisabledComponentsFromMessage(latestMessage)
      });

      await interaction.followUp({
        content: `<@${interaction.user.id}>`,
        embeds: [claimedEmbed]
      });

      return true;
    } catch {
      const payload = {
        embeds: [buildErrorEmbed("Could not process this claim right now.")],
        flags: MessageFlags.Ephemeral
      };

      if (interaction.deferred || interaction.replied) {
        await interaction.followUp(payload).catch(() => null);
      } else {
        await interaction.reply(payload).catch(() => null);
      }
      return true;
    } finally {
      client.claimEventLocks.delete(messageId);
    }
  }
};

