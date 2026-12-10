const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { getMessageLeaderboard } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.leaderboardError(message));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.leaderboard.name)
    .setDescription(COMMAND_META.leaderboard.description)
    .addIntegerOption((option) =>
      option
        .setName(COMMAND_META.leaderboard.options.limit.name)
        .setDescription(COMMAND_META.leaderboard.options.limit.description)
        .setRequired(false)
        .setMinValue(3)
        .setMaxValue(20)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply();

    const limit = interaction.options.getInteger("limit") ?? 10;
    const rows = await getMessageLeaderboard(interaction.guild.id, limit);

    if (!rows.length) {
      const emptyEmbed = new EmbedBuilder()
        .setColor(THEME_COLOR)
        .setDescription(EMBED_COPY.commands.leaderboardEmpty());
      emptyEmbed.setFooter({ text: EMBED_COPY.shared.footers.default });
      await interaction.editReply({ embeds: [emptyEmbed] });
      return;
    }

    const lines = [];
    for (let i = 0; i < rows.length; i += 1) {
      const entry = rows[i];
      const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`;
      lines.push(
        `${medal} <@${entry.userId}>\n` +
          `-# <:dns_clingfy_emoji:1476592669697507338> level: **${entry.level.toLocaleString()}**  •  xp: **${entry.xp.toLocaleString()}**\n` +
          `-# <:dns_clingfy_emoji:1476592669697507338> msgs: **${entry.messageCount.toLocaleString()}**  •  streak: **${entry.streakCount.toLocaleString()}**`
      );
    }

    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(EMBED_COPY.commands.leaderboard(lines))
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.editReply({ embeds: [embed] });
  }
};

