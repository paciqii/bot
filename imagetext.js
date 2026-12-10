const { SlashCommandBuilder, ChannelType, MessageFlags } = require("discord.js");
const { COMMAND_META, PLAIN_TEXT_COPY } = require("../constants/editableContent");

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.imageText.name)
    .setDescription(COMMAND_META.imageText.description)
    .setDMPermission(false)
    .addChannelOption((option) =>
      option
        .setName(COMMAND_META.imageText.options.channel.name)
        .setDescription(COMMAND_META.imageText.options.channel.description)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    )
    .addAttachmentOption((option) =>
      option
        .setName(COMMAND_META.imageText.options.image.name)
        .setDescription(COMMAND_META.imageText.options.image.description)
        .setRequired(true)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.imageText.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetChannel = interaction.options.getChannel("channel", true);
    const image = interaction.options.getAttachment("image", true);

    const isImageByType = image.contentType?.startsWith("image/");
    const isImageBySize = Number.isFinite(image.width) && Number.isFinite(image.height);
    if (!isImageByType && !isImageBySize) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.imageText.invalidAttachment,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!targetChannel?.isTextBased?.()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.imageText.invalidChannel,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const fileName = String(image.name || "image").trim() || "image";

    try {
      await targetChannel.send({
        files: [
          {
            attachment: image.url,
            name: fileName
          }
        ]
      });

      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.imageText.sent(targetChannel),
        flags: MessageFlags.Ephemeral
      });
    } catch {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.imageText.sendFailed,
        flags: MessageFlags.Ephemeral
      });
    }
  }
};
