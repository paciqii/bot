const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.imageError(message));
}

function isValidHttpUrl(value) {
  const text = String(value || "").trim();
  if (!text) return false;

  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.image.name)
    .setDescription(COMMAND_META.image.description)
    .addAttachmentOption((option) =>
      option
        .setName(COMMAND_META.image.options.image.name)
        .setDescription(COMMAND_META.image.options.image.description)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.image.options.url.name)
        .setDescription(COMMAND_META.image.options.url.description)
        .setRequired(false)
        .setMaxLength(1000)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const imageAttachment = interaction.options.getAttachment("image");
    const urlInput = String(interaction.options.getString("url") || "").trim();

    if (!imageAttachment && !urlInput) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Provide an uploaded `image` or a `url`.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (imageAttachment?.contentType && !imageAttachment.contentType.startsWith("image/")) {
      await interaction.reply({
        embeds: [buildErrorEmbed("The uploaded attachment must be an image file.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (urlInput && !isValidHttpUrl(urlInput)) {
      await interaction.reply({
        embeds: [buildErrorEmbed("`url` must be a valid http/https link.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const imageUrl = imageAttachment?.url || urlInput;

    const embed = new EmbedBuilder().setColor(THEME_COLOR).setImage(imageUrl);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.channel?.send({ embeds: [embed] }).catch(() => null);
    await interaction.deleteReply().catch(() => null);
  }
};
