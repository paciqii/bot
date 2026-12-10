const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { getInviteStats } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.invitesError(message));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.invites.name)
    .setDescription(COMMAND_META.invites.description)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.invites.options.user.name)
        .setDescription(COMMAND_META.invites.options.user.description)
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

    const targetUser = interaction.options.getUser("user") || interaction.user;
    const stats = await getInviteStats(interaction.guild.id, targetUser.id);

    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(EMBED_COPY.commands.invites({ targetUser, stats }))
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.reply({ embeds: [embed] });
  }
};

