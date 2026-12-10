const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { getEconomyProfile } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.balanceError(message));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.balance.name)
    .setDescription(COMMAND_META.balance.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const profile = await getEconomyProfile(interaction.guild.id, interaction.user.id);
    const amountText = profile.balance.toLocaleString();

    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(EMBED_COPY.commands.balance(amountText))
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.reply({ embeds: [embed] });
  }
};

