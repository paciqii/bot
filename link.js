const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.linkError(message));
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
    .setName(COMMAND_META.link.name)
    .setDescription(COMMAND_META.link.description)
    .setDMPermission(false)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.link.options.user.name)
        .setDescription(COMMAND_META.link.options.user.description)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.link.options.url.name)
        .setDescription(COMMAND_META.link.options.url.description)
        .setRequired(true)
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

    const targetUser = interaction.options.getUser("user", true);
    const url = String(interaction.options.getString("url", true) || "").trim();

    if (!isValidHttpUrl(url)) {
      await interaction.reply({
        embeds: [buildErrorEmbed("`url` must be a valid http/https link.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const dmEmbed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(EMBED_COPY.commands.linkDm({ fromUser: interaction.user, url }))
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    const delivered = await targetUser
      .send({ embeds: [dmEmbed] })
      .then(() => true)
      .catch(() => false);

    if (!delivered) {
      await interaction.reply({
        embeds: [buildErrorEmbed(`I couldn't DM ${targetUser}. They may have DMs disabled.`)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.link.sent(targetUser),
      flags: MessageFlags.Ephemeral
    });
  }
};

