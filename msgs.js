const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { getUserMessageStats } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.levelError(message));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.level.name)
    .setDescription(COMMAND_META.level.description)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.level.options.user.name)
        .setDescription(COMMAND_META.level.options.user.description)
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
    const stats = await getUserMessageStats(interaction.guild.id, targetUser.id);

    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(EMBED_COPY.commands.level({ targetUser, stats }))
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.reply({ embeds: [embed] });
  }
};

