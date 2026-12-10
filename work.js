const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { claimEconomyWork } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const WORK_REWARD_MIN = 90;
const WORK_REWARD_MAX = 240;
const WORK_COOLDOWN_MS = 60 * 60 * 1000;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.workError(message));
}

function getRandomReward() {
  return Math.floor(Math.random() * (WORK_REWARD_MAX - WORK_REWARD_MIN + 1)) + WORK_REWARD_MIN;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.work.name)
    .setDescription(COMMAND_META.work.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const reward = getRandomReward();
    const claim = await claimEconomyWork(interaction.guild.id, interaction.user.id, reward, WORK_COOLDOWN_MS);

    if (!claim?.ok) {
      if (claim?.reason === "cooldown" && Number.isFinite(claim.retryAtMs)) {
        const retryUnix = Math.floor(claim.retryAtMs / 1000);
        const cooldownEmbed = new EmbedBuilder()
          .setColor(THEME_COLOR)
          .setDescription(EMBED_COPY.commands.workCooldown(retryUnix));
        cooldownEmbed.setFooter({ text: EMBED_COPY.shared.footers.default });
        await interaction.reply({ embeds: [cooldownEmbed] });
        return;
      }

      await interaction.reply({
        embeds: [buildErrorEmbed("Could not complete your work shift right now.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const amountText = claim.amount.toLocaleString();
    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(EMBED_COPY.commands.workSuccess(amountText))
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.reply({ embeds: [embed] });
  }
};

