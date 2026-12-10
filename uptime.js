const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.uptimeError(message));
}

function formatDuration(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds || 0));
  const days = Math.floor(safeSeconds / 86400);
  const hours = Math.floor((safeSeconds % 86400) / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours || parts.length) parts.push(`${hours}h`);
  if (minutes || parts.length) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return parts.join(" ");
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.uptime.name)
    .setDescription(COMMAND_META.uptime.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const uptimeSeconds = process.uptime();
    const startedAtUnix = Math.floor((Date.now() - uptimeSeconds * 1000) / 1000);

    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(
        EMBED_COPY.commands.uptime({
          formattedUptime: formatDuration(uptimeSeconds),
          startedAtUnix
        })
      )
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.reply({
      embeds: [embed],
      flags: MessageFlags.Ephemeral
    });
  }
};

