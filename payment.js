const {
  SlashCommandBuilder,
  MessageFlags
} = require("discord.js");
const { sendPaymentPickerFromCommand } = require("../utils/ticketOrderWorkflow");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("payment")
    .setDescription("Set payment details for the current ticket.")
    .addSubcommand((subcommand) =>
      subcommand
        .setName("set")
        .setDescription("Set the ticket payment amount using the accepted creator's methods.")
        .addStringOption((option) =>
          option
            .setName("amount")
            .setDescription("Payment amount to show in the ticket")
            .setRequired(true)
            .setMaxLength(100)
        )
        .addStringOption((option) =>
          option
            .setName("method")
            .setDescription("Legacy fallback only; the accepted creator's methods take priority")
            .setRequired(false)
            .setMaxLength(200)
        )
        .addStringOption((option) =>
          option
            .setName("link")
            .setDescription("Optional payment link, gamepass link, or payment note")
            .setRequired(false)
            .setMaxLength(500)
        )
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: "This command only works in a server.",
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    if (subcommand !== "set") {
      await interaction.reply({
        content: "Unknown payment subcommand.",
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await sendPaymentPickerFromCommand(interaction, {
      amount: interaction.options.getString("amount", true),
      methodText: interaction.options.getString("method") || "",
      link: interaction.options.getString("link") || ""
    });
  }
};
