const {
  SlashCommandBuilder,
  MessageFlags
} = require("discord.js");
const { PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { resetSharedVouchTotal } = require("../utils/vouchSystem");
const {
  safeInteractionDeferReply,
  safeInteractionReplyOrChannel
} = require("../utils/interactionResponses");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("vouchreset")
    .setDescription("Reset all vouch counters back to 0."),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.vouchCounter.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const acknowledged = await safeInteractionDeferReply(interaction, {
      flags: MessageFlags.Ephemeral
    });
    if (!acknowledged) return;
    const updated = await resetSharedVouchTotal(interaction.guild).catch(() => null);

    await safeInteractionReplyOrChannel(interaction, {
      content: updated?.ok
        ? PLAIN_TEXT_COPY.commands.vouchCounter.updated(updated.totalVouches)
        : PLAIN_TEXT_COPY.commands.vouchCounter.updateFailed
    });
  }
};
