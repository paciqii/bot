const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

const LANGUAGE_CHOICES = [
  { name: "English", value: "en" },
  { name: "German", value: "de" },
  { name: "French", value: "fr" },
  { name: "Spanish", value: "es" },
  { name: "Italian", value: "it" },
  { name: "Portuguese", value: "pt" },
  { name: "Russian", value: "ru" },
  { name: "Turkish", value: "tr" },
  { name: "Arabic", value: "ar" },
  { name: "Japanese", value: "ja" },
  { name: "Korean", value: "ko" },
  { name: "Chinese (Simplified)", value: "zh-CN" }
];

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.translate.error(message));
}

async function fetchTranslation(text, sourceLanguage, targetLanguage) {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), 12000);

  try {
    const url = new URL("https://translate.googleapis.com/translate_a/single");
    url.searchParams.set("client", "gtx");
    url.searchParams.set("sl", sourceLanguage || "auto");
    url.searchParams.set("tl", targetLanguage);
    url.searchParams.set("dt", "t");
    url.searchParams.set("q", text);

    const response = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0"
      }
    });

    if (!response.ok) {
      throw new Error(`Translation service responded with ${response.status}`);
    }

    const payload = await response.json();
    const translated = Array.isArray(payload?.[0])
      ? payload[0].map((segment) => segment?.[0] || "").join("").trim()
      : "";

    if (!translated) {
      throw new Error("No translated text returned.");
    }

    const detectedSource = String(payload?.[2] || sourceLanguage || "auto");
    return {
      translated,
      detectedSource
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.translate.name)
    .setDescription(COMMAND_META.translate.description)
    .addStringOption((option) => {
      let withChoices = option
        .setName(COMMAND_META.translate.options.to.name)
        .setDescription(COMMAND_META.translate.options.to.description)
        .setRequired(true);
      for (const choice of LANGUAGE_CHOICES) {
        withChoices = withChoices.addChoices(choice);
      }
      return withChoices;
    })
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.translate.options.text.name)
        .setDescription(COMMAND_META.translate.options.text.description)
        .setRequired(true)
        .setMaxLength(2000)
    )
    .addStringOption((option) => {
      let withChoices = option
        .setName(COMMAND_META.translate.options.from.name)
        .setDescription(COMMAND_META.translate.options.from.description)
        .setRequired(false)
        .addChoices({ name: "Auto Detect", value: "auto" });
      for (const choice of LANGUAGE_CHOICES) {
        withChoices = withChoices.addChoices(choice);
      }
      return withChoices;
    }),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const text = interaction.options.getString("text", true).trim();
    const targetLanguage = interaction.options.getString("to", true);
    const sourceLanguage = interaction.options.getString("from") || "auto";

    await interaction.deferReply();

    try {
      const result = await fetchTranslation(text, sourceLanguage, targetLanguage);

      const embed = new EmbedBuilder()
        .setColor(THEME_COLOR)
        .setDescription(
          EMBED_COPY.commands.translate.success({
            detectedSource: result.detectedSource,
            targetLanguage,
            originalText: text,
            translatedText: result.translated
          })
        )
        .setFooter({ text: EMBED_COPY.shared.footers.default });

      await interaction.editReply({ embeds: [embed] });
    } catch {
      await interaction.editReply({
        embeds: [buildErrorEmbed("Translation service is currently unavailable. Try again in a moment.")]
      });
    }
  }
};

