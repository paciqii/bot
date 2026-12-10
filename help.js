const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

const HELP_BUTTON_PREFIX = "help:page:";
const HELP_PAGES = EMBED_COPY.commands.help.pages;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.help.error(message));
}

function resolveHelpPage(pageKey) {
  const normalized = String(pageKey || "general").trim().toLowerCase();
  return HELP_PAGES[normalized] ? normalized : "general";
}

function buildHelpEmbed(pageKey) {
  const page = HELP_PAGES[pageKey];
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.help.page(page))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildHelpButtons(activePageKey) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${HELP_BUTTON_PREFIX}general`)
        .setLabel(PLAIN_TEXT_COPY.commands.help.buttons.general)
        .setStyle(activePageKey === "general" ? ButtonStyle.Primary : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${HELP_BUTTON_PREFIX}utility`)
        .setLabel(PLAIN_TEXT_COPY.commands.help.buttons.utility)
        .setStyle(activePageKey === "utility" ? ButtonStyle.Primary : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${HELP_BUTTON_PREFIX}admin`)
        .setLabel(PLAIN_TEXT_COPY.commands.help.buttons.admin)
        .setStyle(activePageKey === "admin" ? ButtonStyle.Primary : ButtonStyle.Secondary)
    )
  ];
}

async function handleHelpButton(interaction) {
  if (!interaction.customId?.startsWith(HELP_BUTTON_PREFIX)) {
    return false;
  }

  const requestedPage = interaction.customId.slice(HELP_BUTTON_PREFIX.length);
  const pageKey = resolveHelpPage(requestedPage);

  await interaction.update({
    embeds: [buildHelpEmbed(pageKey)],
    components: buildHelpButtons(pageKey)
  });

  return true;
}

module.exports = {
  handleHelpButton,
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.help.name)
    .setDescription(COMMAND_META.help.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const initialPage = "general";
    await interaction.reply({
      embeds: [buildHelpEmbed(initialPage)],
      components: buildHelpButtons(initialPage),
      flags: MessageFlags.Ephemeral
    });
  }
};

