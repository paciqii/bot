const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { parseDurationMs } = require("../../utils/timeParsing");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const MIN_REMINDER_MS = 5 * 1000;
const MAX_REMINDER_MS = 20 * 24 * 60 * 60 * 1000;

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.reminder.error(message));
}

function buildReminderSetEmbed(text, dueAtMs) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.reminder.set({ text, dueAtMs }))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildReminderDueEmbed(text) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.reminder.due(text))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function ensureReminderStore(client) {
  if (!client.activeReminders) {
    client.activeReminders = new Map();
  }
  return client.activeReminders;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.reminder.name)
    .setDescription(COMMAND_META.reminder.description)
    .setDMPermission(false)
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.reminder.options.in.name)
        .setDescription(COMMAND_META.reminder.options.in.description)
        .setRequired(true)
        .setMaxLength(40)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.reminder.options.text.name)
        .setDescription(COMMAND_META.reminder.options.text.description)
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

    const durationInput = interaction.options.getString("in", true).trim();
    const reminderText = interaction.options.getString("text", true).trim();

    const durationMs = parseDurationMs(durationInput);
    if (!durationMs || durationMs < MIN_REMINDER_MS || durationMs > MAX_REMINDER_MS) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Invalid `in` value. Use between 5s and 20d (example: `10m`, `2h`, `1d`).")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const dueAtMs = Date.now() + durationMs;
    const reminderId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

    const store = ensureReminderStore(interaction.client);
    const timeoutHandle = setTimeout(async () => {
      store.delete(reminderId);

      const dueEmbed = buildReminderDueEmbed(reminderText);
      const deliveredInDm = await interaction.user
        .send({ embeds: [dueEmbed] })
        .then(() => true)
        .catch(() => false);

      if (!deliveredInDm) {
        const fallbackChannel = await interaction.client.channels
          .fetch(interaction.channelId)
          .catch(() => null);
        if (fallbackChannel?.isTextBased?.()) {
          await fallbackChannel
            .send({
              content: `<@${interaction.user.id}>`,
              embeds: [dueEmbed],
              allowedMentions: { users: [interaction.user.id] }
            })
            .catch(() => null);
        }
      }
    }, durationMs);

    store.set(reminderId, {
      id: reminderId,
      userId: interaction.user.id,
      channelId: interaction.channelId,
      text: reminderText,
      dueAtMs,
      timeoutHandle
    });

    await interaction.reply({
      embeds: [buildReminderSetEmbed(reminderText, dueAtMs)],
      flags: MessageFlags.Ephemeral
    });
  }
};

