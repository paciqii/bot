const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  ChannelType
} = require("discord.js");
const {
  upsertStickyMessage,
  deleteStickyMessage
} = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildSuccessEmbed(body) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.stickyMessage.success(body))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function normalizeStickyMode(value) {
  return String(value || "").trim().toLowerCase() === "embed" ? "embed" : "raw";
}

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.stickyMessage.error(message));
}

function buildPromptEmbed(targetChannel, mode) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.stickyMessage.prompt(targetChannel, mode))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function resolveTargetChannel(interaction, required = false) {
  const channel = interaction.options.getChannel("channel", required);
  if (channel) return channel;
  return interaction.channel;
}

function getGuildStickyMap(client, guildId) {
  if (!client.stickyMessages) client.stickyMessages = new Map();
  if (!client.stickyMessages.has(guildId)) {
    client.stickyMessages.set(guildId, new Map());
  }
  return client.stickyMessages.get(guildId);
}

function sanitizeButtonId(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 40);
}

function isValidHttpUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.stickyMessage.name)
    .setDescription(COMMAND_META.stickyMessage.description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.stickyMessage.subcommands.add.name)
        .setDescription(COMMAND_META.stickyMessage.subcommands.add.description)
        .addChannelOption((option) =>
          option
            .setName(COMMAND_META.stickyMessage.subcommands.add.options.channel.name)
            .setDescription(COMMAND_META.stickyMessage.subcommands.add.options.channel.description)
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.stickyMessage.subcommands.add.options.mode.name)
            .setDescription(COMMAND_META.stickyMessage.subcommands.add.options.mode.description)
            .addChoices(
              { name: PLAIN_TEXT_COPY.commands.stickyMessage.choices.raw, value: "raw" },
              { name: PLAIN_TEXT_COPY.commands.stickyMessage.choices.embed, value: "embed" }
            )
            .setRequired(false)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.stickyMessage.subcommands.delete.name)
        .setDescription(COMMAND_META.stickyMessage.subcommands.delete.description)
        .addChannelOption((option) =>
          option
            .setName(COMMAND_META.stickyMessage.subcommands.delete.options.channel.name)
            .setDescription(COMMAND_META.stickyMessage.subcommands.delete.options.channel.description)
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.stickyMessage.subcommands.list.name)
        .setDescription(COMMAND_META.stickyMessage.subcommands.list.description)
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.stickyMessage.subcommands.button.name)
        .setDescription(COMMAND_META.stickyMessage.subcommands.button.description)
        .addChannelOption((option) =>
          option
            .setName(COMMAND_META.stickyMessage.subcommands.button.options.channel.name)
            .setDescription(COMMAND_META.stickyMessage.subcommands.button.options.channel.description)
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.stickyMessage.subcommands.button.options.buttonId.name)
            .setDescription(COMMAND_META.stickyMessage.subcommands.button.options.buttonId.description)
            .setRequired(true)
            .setMaxLength(40)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.stickyMessage.subcommands.button.options.label.name)
            .setDescription(COMMAND_META.stickyMessage.subcommands.button.options.label.description)
            .setRequired(true)
            .setMaxLength(80)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.stickyMessage.subcommands.button.options.url.name)
            .setDescription(COMMAND_META.stickyMessage.subcommands.button.options.url.description)
            .setRequired(true)
            .setMaxLength(500)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.stickyMessage.subcommands.button.options.emoji.name)
            .setDescription(COMMAND_META.stickyMessage.subcommands.button.options.emoji.description)
            .setRequired(false)
            .setMaxLength(100)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.stickyMessage.subcommands.removeButton.name)
        .setDescription(COMMAND_META.stickyMessage.subcommands.removeButton.description)
        .addChannelOption((option) =>
          option
            .setName(COMMAND_META.stickyMessage.subcommands.removeButton.options.channel.name)
            .setDescription(COMMAND_META.stickyMessage.subcommands.removeButton.options.channel.description)
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.stickyMessage.subcommands.removeButton.options.buttonId.name)
            .setDescription(COMMAND_META.stickyMessage.subcommands.removeButton.options.buttonId.description)
            .setRequired(true)
            .setMaxLength(40)
        )
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.inGuildOnly)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (typeof interaction.client.ensureStickyMessagesLoaded === "function") {
      await interaction.client.ensureStickyMessagesLoaded();
    }

    const guildId = interaction.guild.id;
    const subcommand = interaction.options.getSubcommand();
    const guildStickyMap = getGuildStickyMap(interaction.client, guildId);

    if (subcommand === "list") {
      const entries = Array.from(guildStickyMap.values());

      if (!entries.length) {
        await interaction.reply({
          embeds: [buildSuccessEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.noStickies)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const lines = entries.slice(0, 20).map((entry, index) => {
        const mode = normalizeStickyMode(entry.mode);
        const preview = String(entry.content || "").replace(/\s+/g, " ").trim().slice(0, 70);
        return EMBED_COPY.commands.stickyMessage.listLine({
          index: index + 1,
          channelMention: `<#${entry.channelId}>`,
          mode,
          buttonCount: (entry.buttons || []).length,
          preview: preview || PLAIN_TEXT_COPY.commands.stickyMessage.emptyPreview
        });
      });

      await interaction.reply({
        embeds: [
          buildSuccessEmbed(
            EMBED_COPY.commands.stickyMessage.listBody(entries.length, lines.join("\n\n"))
          )
        ],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (subcommand === "add") {
      const targetChannel = resolveTargetChannel(interaction, false);
      const mode = normalizeStickyMode(interaction.options.getString("mode"));
      if (!targetChannel) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.unresolvedTargetChannel)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (!interaction.channel || typeof interaction.channel.awaitMessages !== "function") {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.unreadableFollowupChannel)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.reply({
        embeds: [buildPromptEmbed(targetChannel, mode)],
        flags: MessageFlags.Ephemeral
      });

      const collected = await interaction.channel
        .awaitMessages({
          max: 1,
          time: 180000,
          filter: (message) =>
            message.author.id === interaction.user.id &&
            message.channelId === interaction.channelId &&
            !message.author.bot
        })
        .catch(() => null);

      const stickyMessage = collected?.first?.();
      if (!stickyMessage) {
        await interaction.followUp({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.timedOutWaiting)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (stickyMessage.content.trim().toLowerCase() === "cancel") {
        await interaction.followUp({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.canceled)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const content = stickyMessage.content;
      if (!content.trim()) {
        await interaction.followUp({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.emptyContent)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const maxLength = mode === "embed" ? 4096 : 2000;
      if (content.length > maxLength) {
        await interaction.followUp({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.tooLong(maxLength, mode))],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const existing = guildStickyMap.get(targetChannel.id);
      const nextConfig = {
        guildId,
        channelId: targetChannel.id,
        content,
        mode,
        messageId: existing?.messageId || null,
        buttons: Array.isArray(existing?.buttons) ? existing.buttons : []
      };

      const saved = await upsertStickyMessage(nextConfig);
      if (!saved) {
        await interaction.followUp({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.saveFailed)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      guildStickyMap.set(targetChannel.id, nextConfig);
      if (typeof interaction.client.refreshStickyMessageForChannel === "function") {
        await interaction.client.refreshStickyMessageForChannel(targetChannel);
      }

      await interaction.followUp({
        embeds: [
          buildSuccessEmbed(
            EMBED_COPY.commands.stickyMessage.added(targetChannel, mode)
          )
        ],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (subcommand === "delete") {
      const targetChannel = resolveTargetChannel(interaction, false);
      if (!targetChannel) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.unresolvedTargetChannel)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const existing = guildStickyMap.get(targetChannel.id);
      if (!existing) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.missingSticky)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (existing.messageId) {
        const oldSticky = await targetChannel.messages.fetch(existing.messageId).catch(() => null);
        if (oldSticky) {
          await oldSticky.delete().catch(() => null);
        }
      }

      await deleteStickyMessage(guildId, targetChannel.id);
      guildStickyMap.delete(targetChannel.id);

      await interaction.reply({
        embeds: [buildSuccessEmbed(EMBED_COPY.commands.stickyMessage.removed(targetChannel))],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (subcommand === "button") {
      const targetChannel = resolveTargetChannel(interaction, true);
      const existing = guildStickyMap.get(targetChannel.id);
      if (!existing) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.setStickyFirst)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const buttonId = sanitizeButtonId(interaction.options.getString("button_id", true));
      const label = interaction.options.getString("label", true).trim();
      const url = interaction.options.getString("url", true).trim();
      const emoji = interaction.options.getString("emoji")?.trim() || "";

      if (!buttonId) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.invalidButtonId)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (!isValidHttpUrl(url)) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.invalidUrl)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const buttons = Array.isArray(existing.buttons) ? [...existing.buttons] : [];
      if (buttons.some((button) => button.id === buttonId)) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.duplicateButton(buttonId))],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (buttons.length >= 10) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.maxButtons)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      buttons.push({ id: buttonId, label, url, emoji });
      const nextConfig = {
        ...existing,
        buttons
      };

      const saved = await upsertStickyMessage(nextConfig);
      if (!saved) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.saveButtonFailed)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      guildStickyMap.set(targetChannel.id, nextConfig);
      if (typeof interaction.client.refreshStickyMessageForChannel === "function") {
        await interaction.client.refreshStickyMessageForChannel(targetChannel);
      }

      await interaction.reply({
        embeds: [
          buildSuccessEmbed(
            EMBED_COPY.commands.stickyMessage.buttonAdded(buttonId, targetChannel, label)
          )
        ],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetChannel = resolveTargetChannel(interaction, true);
    const existing = guildStickyMap.get(targetChannel.id);
    if (!existing) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.missingSticky)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const buttonId = sanitizeButtonId(interaction.options.getString("button_id", true));
    const buttons = Array.isArray(existing.buttons) ? [...existing.buttons] : [];
    const filtered = buttons.filter((button) => button.id !== buttonId);

    if (filtered.length === buttons.length) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.missingStickyButton(buttonId))],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const nextConfig = {
      ...existing,
      buttons: filtered
    };

    const saved = await upsertStickyMessage(nextConfig);
    if (!saved) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stickyMessage.updateButtonsFailed)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    guildStickyMap.set(targetChannel.id, nextConfig);
    if (typeof interaction.client.refreshStickyMessageForChannel === "function") {
      await interaction.client.refreshStickyMessageForChannel(targetChannel);
    }

    await interaction.reply({
      embeds: [buildSuccessEmbed(EMBED_COPY.commands.stickyMessage.buttonRemoved(buttonId, targetChannel))],
      flags: MessageFlags.Ephemeral
    });
  }
};

