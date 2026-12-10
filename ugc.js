const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const { safeInteractionDeferReply } = require("../utils/interactionResponses");
const { COMMAND_META, UGC_FORM_TEXT } = require("../constants/editableContent");

module.exports = {
  UGC_FORM_TEXT,
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.ugc.name)
    .setDescription(COMMAND_META.ugc.description),
  async execute(interaction) {
    const acknowledged = await safeInteractionDeferReply(interaction, { flags: MessageFlags.Ephemeral });
    if (!acknowledged) return;
    await interaction.channel?.send({ content: UGC_FORM_TEXT }).catch(() => null);
    await interaction.deleteReply().catch(() => null);
  }
};
