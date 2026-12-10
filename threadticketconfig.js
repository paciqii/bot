const {
  SlashCommandBuilder,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require("discord.js");
const { upsertThreadTicketConfig } = require("../services/stateStore");
const {
  COMMAND_META,
  EMBED_COPY,
  PLAIN_TEXT_COPY,
  THREAD_TICKET_PANEL_TEXT
} = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const THREAD_TICKET_OPEN_BUTTON_ID = "threadticket:open";

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.threadTicketConfig.error(message));
}

function normalizeRoleIds(roleIds) {
  const unique = [];
  const seen = new Set();
  for (const rawRoleId of roleIds || []) {
    const roleId = String(rawRoleId || "").trim();
    if (!roleId || seen.has(roleId)) continue;
    seen.add(roleId);
    unique.push(roleId);
  }
  return unique.slice(0, 5);
}

function normalizeThreadTicketConfig(rawConfig) {
  const guildId = String(rawConfig?.guildId || "").trim();
  if (!guildId) return null;

  const panelChannelId = String(rawConfig?.panelChannelId || "").trim() || null;
  const threadParentChannelId = String(rawConfig?.threadParentChannelId || "").trim() || null;
  const transcriptChannelId = String(rawConfig?.transcriptChannelId || "").trim() || null;
  const helperUserId = String(rawConfig?.helperUserId || "").trim() || null;
  const complianceRoleId = String(rawConfig?.complianceRoleId || "").trim() || null;

  const supportRoleIds = normalizeRoleIds(rawConfig?.supportRoleIds);

  return {
    guildId,
    panelChannelId,
    threadParentChannelId,
    transcriptChannelId,
    helperUserId,
    complianceRoleId,
    supportRoleIds,
    updatedAtMs: Date.now()
  };
}

function setThreadTicketConfigRuntime(client, config) {
  if (!(client.threadTicketConfigs instanceof Map)) {
    client.threadTicketConfigs = new Map();
  }

  const normalized = normalizeThreadTicketConfig(config);
  if (!normalized) return null;

  client.threadTicketConfigs.set(normalized.guildId, normalized);
  return normalized;
}

function getThreadTicketConfig(client, guildId) {
  const guildKey = String(guildId || "").trim();
  if (!guildKey) return null;

  if (!(client.threadTicketConfigs instanceof Map)) {
    client.threadTicketConfigs = new Map();
  }

  return client.threadTicketConfigs.get(guildKey) || null;
}

function buildThreadTicketPanelEmbed(guild) {
  const guildIcon = guild?.iconURL?.({ extension: "png", size: 256 }) || null;
  const embed = new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(THREAD_TICKET_PANEL_TEXT)
    .setFooter({ text: EMBED_COPY.shared.footers.default });

  if (guildIcon) embed.setThumbnail(guildIcon);
  return embed;
}

function buildThreadTicketOpenRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(THREAD_TICKET_OPEN_BUTTON_ID)
      .setEmoji({ id: "1476901722399178804", name: "clingfy_dns" })
      .setLabel(PLAIN_TEXT_COPY.commands.threadTicketConfig.openButton)
      .setStyle(ButtonStyle.Secondary)
  );
}

function buildConfigSummary(config) {
  const supportRoleText = config.supportRoleIds.length
    ? config.supportRoleIds.map((roleId) => `<@&${roleId}>`).join(", ")
    : PLAIN_TEXT_COPY.commands.threadTicketConfig.none;

  return (
    `<:dns_clingfy_emoji:1476592669697507338> panel channel: ${
      config.panelChannelId ? `<#${config.panelChannelId}>` : PLAIN_TEXT_COPY.commands.threadTicketConfig.notSet
    }\n` +
    `<:dns_clingfy_emoji:1476592669697507338> thread parent: ${
      config.threadParentChannelId
        ? `<#${config.threadParentChannelId}>`
        : PLAIN_TEXT_COPY.commands.threadTicketConfig.notSet
    }\n` +
    `<:dns_clingfy_emoji:1476592669697507338> transcript channel: ${
      config.transcriptChannelId
        ? `<#${config.transcriptChannelId}>`
        : PLAIN_TEXT_COPY.commands.threadTicketConfig.notSet
    }\n` +
    `<:dns_clingfy_emoji:1476592669697507338> helper user: ${
      config.helperUserId ? `<@${config.helperUserId}>` : PLAIN_TEXT_COPY.commands.threadTicketConfig.notSet
    }\n` +
    `<:dns_clingfy_emoji:1476592669697507338> support roles: ${supportRoleText}\n` +
    `<:dns_clingfy_emoji:1476592669697507338> compliance role: ${
      config.complianceRoleId
        ? `<@&${config.complianceRoleId}>`
        : PLAIN_TEXT_COPY.commands.threadTicketConfig.notSet
    }`
  );
}

module.exports = {
  THREAD_TICKET_OPEN_BUTTON_ID,
  buildThreadTicketPanelEmbed,
  buildThreadTicketOpenRow,
  getThreadTicketConfig,
  setThreadTicketConfigRuntime,
  normalizeThreadTicketConfig,

  data: new SlashCommandBuilder()
    .setName(COMMAND_META.threadTicketConfig.name)
    .setDescription(COMMAND_META.threadTicketConfig.description)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.threadTicketConfig.subcommands.set.name)
        .setDescription(COMMAND_META.threadTicketConfig.subcommands.set.description)
        .addChannelOption((option) =>
          option
            .setName(COMMAND_META.threadTicketConfig.subcommands.set.options.panelChannel.name)
            .setDescription(COMMAND_META.threadTicketConfig.subcommands.set.options.panelChannel.description)
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true)
        )
        .addChannelOption((option) =>
          option
            .setName(COMMAND_META.threadTicketConfig.subcommands.set.options.threadParentChannel.name)
            .setDescription(
              COMMAND_META.threadTicketConfig.subcommands.set.options.threadParentChannel.description
            )
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
        .addChannelOption((option) =>
          option
            .setName(COMMAND_META.threadTicketConfig.subcommands.set.options.transcriptChannel.name)
            .setDescription(
              COMMAND_META.threadTicketConfig.subcommands.set.options.transcriptChannel.description
            )
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
        .addUserOption((option) =>
          option
            .setName(COMMAND_META.threadTicketConfig.subcommands.set.options.helperUser.name)
            .setDescription(COMMAND_META.threadTicketConfig.subcommands.set.options.helperUser.description)
            .setRequired(false)
        )
        .addRoleOption((option) =>
          option
            .setName(COMMAND_META.threadTicketConfig.subcommands.set.options.supportRoleOne.name)
            .setDescription(
              COMMAND_META.threadTicketConfig.subcommands.set.options.supportRoleOne.description
            )
            .setRequired(false)
        )
        .addRoleOption((option) =>
          option
            .setName(COMMAND_META.threadTicketConfig.subcommands.set.options.supportRoleTwo.name)
            .setDescription(
              COMMAND_META.threadTicketConfig.subcommands.set.options.supportRoleTwo.description
            )
            .setRequired(false)
        )
        .addRoleOption((option) =>
          option
            .setName(COMMAND_META.threadTicketConfig.subcommands.set.options.complianceRole.name)
            .setDescription(
              COMMAND_META.threadTicketConfig.subcommands.set.options.complianceRole.description
            )
            .setRequired(false)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.threadTicketConfig.subcommands.show.name)
        .setDescription(COMMAND_META.threadTicketConfig.subcommands.show.description)
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.threadTicketConfig.subcommands.panel.name)
        .setDescription(COMMAND_META.threadTicketConfig.subcommands.panel.description)
        .addChannelOption((option) =>
          option
            .setName(COMMAND_META.threadTicketConfig.subcommands.panel.options.channel.name)
            .setDescription(COMMAND_META.threadTicketConfig.subcommands.panel.options.channel.description)
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.threadTicketConfig.inGuildOnly)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const guildId = interaction.guildId;
    const subcommand = interaction.options.getSubcommand();

    if (subcommand === "set") {
      const panelChannel = interaction.options.getChannel("panel_channel", true);
      const threadParentChannel = interaction.options.getChannel("thread_parent_channel", true);
      const transcriptChannel = interaction.options.getChannel("transcript_channel");
      const helperUser = interaction.options.getUser("helper_user");
      const supportRoleOne = interaction.options.getRole("support_role_one");
      const supportRoleTwo = interaction.options.getRole("support_role_two");
      const complianceRole = interaction.options.getRole("compliance_role");

      if (!panelChannel?.isTextBased?.()) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.threadTicketConfig.panelChannelMustBeText)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (threadParentChannel?.type !== ChannelType.GuildText) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.threadTicketConfig.threadParentMustBeText)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (transcriptChannel && !transcriptChannel.isTextBased?.()) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.threadTicketConfig.transcriptMustBeText)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const normalized = normalizeThreadTicketConfig({
        guildId,
        panelChannelId: panelChannel.id,
        threadParentChannelId: threadParentChannel.id,
        transcriptChannelId: transcriptChannel?.id || null,
        helperUserId: helperUser?.id || null,
        supportRoleIds: [supportRoleOne?.id, supportRoleTwo?.id].filter(Boolean),
        complianceRoleId: complianceRole?.id || null
      });

      const saved = (await upsertThreadTicketConfig(normalized)) || normalized;
      const runtimeConfig = setThreadTicketConfigRuntime(interaction.client, saved);

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(THEME_COLOR)
            .setDescription(EMBED_COPY.commands.threadTicketConfig.configured(buildConfigSummary(runtimeConfig)))
            .setFooter({ text: EMBED_COPY.shared.footers.default })
        ],
        flags: MessageFlags.Ephemeral,
        allowedMentions: {
          roles: runtimeConfig.supportRoleIds,
          users: runtimeConfig.helperUserId ? [runtimeConfig.helperUserId] : []
        }
      });
      return;
    }

    if (subcommand === "show") {
      const existingConfig = getThreadTicketConfig(interaction.client, guildId);
      if (!existingConfig) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.threadTicketConfig.missingConfig)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(THEME_COLOR)
            .setDescription(EMBED_COPY.commands.threadTicketConfig.current(buildConfigSummary(existingConfig)))
            .setFooter({ text: EMBED_COPY.shared.footers.default })
        ],
        flags: MessageFlags.Ephemeral,
        allowedMentions: {
          roles: existingConfig.supportRoleIds,
          users: existingConfig.helperUserId ? [existingConfig.helperUserId] : []
        }
      });
      return;
    }

    if (subcommand === "panel") {
      const existingConfig = getThreadTicketConfig(interaction.client, guildId);
      if (!existingConfig) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.threadTicketConfig.missingConfig)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const selectedChannel = interaction.options.getChannel("channel");
      const targetChannel =
        selectedChannel ||
        interaction.guild.channels.cache.get(existingConfig.panelChannelId) ||
        (await interaction.guild.channels.fetch(existingConfig.panelChannelId).catch(() => null));

      if (!targetChannel?.isTextBased?.()) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.threadTicketConfig.invalidPanelChannel)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const sent = await targetChannel.send({
        embeds: [buildThreadTicketPanelEmbed(interaction.guild)],
        components: [buildThreadTicketOpenRow()]
      });

      if (typeof interaction.client.registerInteractiveMessage === "function") {
        interaction.client.registerInteractiveMessage(sent);
      }

      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.threadTicketConfig.panelSent(targetChannel),
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.reply({
      embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.threadTicketConfig.unknownSubcommand)],
      flags: MessageFlags.Ephemeral
    });
  }
};

