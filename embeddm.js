const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.embedDm.error(message));
}

function buildPromptEmbed(targetUser) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.embedDm.prompt(targetUser))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildSuccessEmbed(targetUser) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.embedDm.success(targetUser))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function unwrapCodeBlock(input) {
  const value = String(input || "").trim();
  const match = value.match(/^```(?:[a-zA-Z]+)?\n([\s\S]*?)\n```$/);
  if (match) return match[1].trim();
  return value;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.embedDm.name)
 .setDescription(COMMAND_META.embedDm.description)
.addUserOption((option) =>
  option
    .setName(COMMAND_META.embedDm.options.user.name)
    .setDescription(COMMAND_META.embedDm.options.user.description)
    .setRequired(true)
)
.addStringOption((option) =>
  option
    .setName("preset")
    .setDescription("Choose a preset DM message.")
    .addChoices({
      name: "checkdm",
      value: "checkdm"
    })
    .setRequired(false)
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
    const preset = interaction.options.getString("preset");

    if (targetUser.bot) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Please choose a non-bot user.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!interaction.channel || typeof interaction.channel.awaitMessages !== "function") {
      await interaction.reply({
        embeds: [buildErrorEmbed("I can't read follow-up messages in this channel type.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.reply({
      embeds: [buildPromptEmbed(targetUser)],
      flags: MessageFlags.Ephemeral
    });

    const collected = await interaction.channel
      .awaitMessages({
        max: 1,
        time: 180000,
        filter: (message) =>
          message.author.id === interaction.user.id &&
          message.channelId === interaction.channelId &&
          !message.author.bot
      })
      .catch(() => null);

    const templateMessage = collected?.first?.();
    if (!templateMessage) {
      await interaction.followUp({
        embeds: [buildErrorEmbed("Timed out waiting for your message.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (templateMessage.content.trim().toLowerCase() === "cancel") {
      await interaction.followUp({
        embeds: [buildErrorEmbed("Embed DM canceled.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

 const input = templateMessage.content.trim();

const description =
  input.toLowerCase() === "checkdm"
    ? EMBED_COPY.core.embedDmCheckDm
    : unwrapCodeBlock(input);

if (!description.trim()) {
      await interaction.followUp({
        embeds: [buildErrorEmbed("Your message was empty.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (description.length > 4096) {
      await interaction.followUp({
        embeds: [buildErrorEmbed("Embed text is too long. Max description length is 4096 characters.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const dmEmbed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(description)
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    try {
      await targetUser.send({ embeds: [dmEmbed] });
    } catch {
      await interaction.followUp({
        embeds: [buildErrorEmbed(`I couldn't DM ${targetUser}. They may have DMs disabled.`)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.followUp({
      embeds: [buildSuccessEmbed(targetUser)],
      flags: MessageFlags.Ephemeral
    });
  }
};

