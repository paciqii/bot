const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.pingError(message));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.ping.name)
    .setDescription(COMMAND_META.ping.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const gatewayMs = Math.max(0, Math.round(interaction.client.ws.ping || 0));
    const apiStart = Date.now();

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const apiMs = Math.max(0, Date.now() - apiStart);

    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(EMBED_COPY.commands.ping({ gatewayMs, apiMs }))
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.editReply({ embeds: [embed] });
  }
};

