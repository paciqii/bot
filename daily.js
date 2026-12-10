const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { claimEconomyDaily } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const DAILY_REWARD_AMOUNT = 250;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.dailyError(message));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.daily.name)
    .setDescription(COMMAND_META.daily.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const claimResult = await claimEconomyDaily(interaction.guild.id, interaction.user.id, DAILY_REWARD_AMOUNT);

    if (!claimResult?.ok) {
      if (claimResult?.reason === "cooldown" && Number.isFinite(claimResult.retryAtMs)) {
        const retryUnix = Math.floor(claimResult.retryAtMs / 1000);
        const cooldownEmbed = new EmbedBuilder()
          .setColor(THEME_COLOR)
          .setDescription(EMBED_COPY.commands.dailyCooldown(retryUnix));
        cooldownEmbed.setFooter({ text: EMBED_COPY.shared.footers.default });
        await interaction.reply({ embeds: [cooldownEmbed] });
        return;
      }

      await interaction.reply({
        embeds: [buildErrorEmbed("Could not claim daily right now. Please try again.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const amountText = claimResult.amount.toLocaleString();
    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(EMBED_COPY.commands.dailySuccess(amountText))
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.reply({ embeds: [embed] });
  }
};

