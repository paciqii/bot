const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.shortenError(message));
}

function normalizeHttpUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function shortenUrl(longUrl) {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), 12000);

  try {
    const endpoint = new URL("https://is.gd/create.php");
    endpoint.searchParams.set("format", "simple");
    endpoint.searchParams.set("url", longUrl);

    const response = await fetch(endpoint, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0"
      }
    });

    if (!response.ok) {
      throw new Error(`URL shortener returned ${response.status}`);
    }

    const body = String(await response.text()).trim();
    if (!body || !/^https?:\/\//i.test(body) || body.toLowerCase().startsWith("error")) {
      throw new Error("Invalid short URL response.");
    }

    return body;
  } finally {
    clearTimeout(timeoutHandle);
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.shorten.name)
    .setDescription(COMMAND_META.shorten.description)
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.shorten.options.url.name)
        .setDescription(COMMAND_META.shorten.options.url.description)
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

    const inputUrl = interaction.options.getString("url", true);
    const normalizedUrl = normalizeHttpUrl(inputUrl);

    if (!normalizedUrl) {
      await interaction.reply({
        embeds: [buildErrorEmbed("`url` must be a valid http/https URL.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply();

    try {
      const shortUrl = await shortenUrl(normalizedUrl);

      const embed = new EmbedBuilder()
        .setColor(THEME_COLOR)
        .setDescription(EMBED_COPY.commands.shortenSuccess({ normalizedUrl, shortUrl }))
        .setFooter({ text: EMBED_COPY.shared.footers.default });

      await interaction.editReply({ embeds: [embed] });
    } catch {
      await interaction.editReply({
        embeds: [buildErrorEmbed("URL shortener is unavailable right now. Try again shortly.")]
      });
    }
  }
};

