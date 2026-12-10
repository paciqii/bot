const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags
} = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildResultEmbed({ targetUser, channel }) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.removeUser.result({ targetUser, channel }));
}

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.removeUser.error(message));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.removeUser.name)
    .setDescription(COMMAND_META.removeUser.description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.removeUser.options.user.name)
        .setDescription(COMMAND_META.removeUser.options.user.description)
        .setRequired(true)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const channel = interaction.channel;
    const targetUser = interaction.options.getUser("user", true);

    const member =
      interaction.member?.roles?.cache
        ? interaction.member
        : await interaction.guild.members.fetch(interaction.user.id).catch(() => null);

    if (!member?.permissions?.has(PermissionFlagsBits.ManageChannels)) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You are missing the `Manage Channels` permission.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!channel.isTextBased() && !channel.isVoiceBased()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in text or voice channels.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    try {
      await channel.permissionOverwrites.delete(targetUser.id);

      await interaction.reply({
        embeds: [
          buildResultEmbed({
            targetUser,
            channel
          }).setFooter({ text: EMBED_COPY.shared.footers.default })
        ]
      });
    } catch (error) {
      await interaction.reply({
        embeds: [buildErrorEmbed(`Failed to remove user: ${error?.message || "unknown error"}`)],
        flags: MessageFlags.Ephemeral
      });
    }
  }
};

