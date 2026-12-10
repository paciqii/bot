const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { transferEconomyBalance } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.giveError(message));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.give.name)
    .setDescription(COMMAND_META.give.description)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.give.options.user.name)
        .setDescription(COMMAND_META.give.options.user.description)
        .setRequired(true)
    )
    .addIntegerOption((option) =>
      option
        .setName(COMMAND_META.give.options.amount.name)
        .setDescription(COMMAND_META.give.options.amount.description)
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(1_000_000_000)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetUser = interaction.options.getUser("user", true);
    const amount = interaction.options.getInteger("amount", true);

    if (targetUser.bot) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You can’t give balance to bots.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (targetUser.id === interaction.user.id) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You can’t give balance to yourself.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const transfer = await transferEconomyBalance(
      interaction.guild.id,
      interaction.user.id,
      targetUser.id,
      amount
    );

    if (!transfer?.ok) {
      const reasonMessage =
        transfer?.reason === "insufficient"
          ? "You don’t have enough balance for that transfer."
          : "Could not process this transfer right now.";

      await interaction.reply({
        embeds: [buildErrorEmbed(reasonMessage)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const amountText = transfer.amount.toLocaleString();
    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(
        EMBED_COPY.commands.giveSuccess({
          fromUser: interaction.user,
          targetUser,
          amountText
        })
      )
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.reply({ embeds: [embed] });
  }
};

