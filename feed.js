const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { feedEconomyPet } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.feedError(message));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.feed.name)
    .setDescription(COMMAND_META.feed.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const fed = await feedEconomyPet(interaction.guild.id, interaction.user.id);

    if (!fed?.ok) {
      if (fed?.reason === "no_pet") {
        await interaction.reply({
          embeds: [buildErrorEmbed("You don’t have a pet yet. Use `/adopt` first.")],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.reply({
        embeds: [buildErrorEmbed("Could not feed your pet right now. Please try again.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(EMBED_COPY.commands.feedSuccess())
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.reply({ embeds: [embed] });
  }
};

