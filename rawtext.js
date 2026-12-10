const { SlashCommandBuilder, ChannelType, MessageFlags } = require("discord.js");
const { COMMAND_META, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { SERVER_CONFIG } = require("../config/server");
const OWNER_ACCESS_ROLE_IDS = SERVER_CONFIG.roles.ownerAccess;

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.rawText.name)
    .setDescription(COMMAND_META.rawText.description)
    .setDMPermission(false)
    .addChannelOption((option) =>
      option
        .setName(COMMAND_META.rawText.options.channel.name)
        .setDescription(COMMAND_META.rawText.options.channel.description)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.rawText.options.text.name)
        .setDescription(COMMAND_META.rawText.options.text.description)
        .setRequired(true)
        .setMaxLength(2000)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.rawText.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const member = interaction.member ?? (await interaction.guild.members.fetch(interaction.user.id).catch(() => null));
    const hasOwnerAccess = OWNER_ACCESS_ROLE_IDS.some((roleId) => member?.roles?.cache?.has(roleId));
    if (!hasOwnerAccess) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.rawText.noPermission,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetChannel = interaction.options.getChannel("channel", true);
    const text = interaction.options.getString("text", true);

    if (!targetChannel?.isTextBased?.()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.rawText.invalidChannel,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!String(text || "").trim()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.rawText.emptyText,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    try {
      await targetChannel.send({ content: text });
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.rawText.sent(targetChannel),
        flags: MessageFlags.Ephemeral
      });
    } catch {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.rawText.sendFailed,
        flags: MessageFlags.Ephemeral
      });
    }
  }
};
