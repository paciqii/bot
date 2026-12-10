const {
  SlashCommandBuilder,
  EmbedBuilder,
  ChannelType,
  MessageFlags
} = require("discord.js");
const { parseWhenToMs } = require("../../utils/timeParsing");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const MIN_SCHEDULE_AHEAD_MS = 5 * 1000;
const MAX_SCHEDULE_AHEAD_MS = 30 * 24 * 60 * 60 * 1000;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.schedule.error(message));
}

function buildSuccessEmbed({ targetChannel, messageContent, postAtMs }) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.schedule.success({ targetChannel, messageContent, postAtMs }))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function ensureScheduleStore(client) {
  if (!client.scheduledMessages) {
    client.scheduledMessages = new Map();
  }
  return client.scheduledMessages;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.schedule.name)
    .setDescription(COMMAND_META.schedule.description)
    .setDMPermission(false)
    .addChannelOption((option) =>
      option
        .setName(COMMAND_META.schedule.options.channel.name)
        .setDescription(COMMAND_META.schedule.options.channel.description)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.schedule.options.when.name)
        .setDescription(COMMAND_META.schedule.options.when.description)
        .setRequired(true)
        .setMaxLength(120)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.schedule.options.message.name)
        .setDescription(COMMAND_META.schedule.options.message.description)
        .setRequired(true)
        .setMaxLength(2000)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetChannel = interaction.options.getChannel("channel", true);
    const whenInput = interaction.options.getString("when", true).trim();
    const messageContent = interaction.options.getString("message", true);

    const postAtMs = parseWhenToMs(whenInput, Date.now());
    if (!postAtMs) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Invalid `when` value. Use relative time (`30m`, `2h`) or a valid date/time.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const deltaMs = postAtMs - Date.now();
    if (deltaMs < MIN_SCHEDULE_AHEAD_MS || deltaMs > MAX_SCHEDULE_AHEAD_MS) {
      await interaction.reply({
        embeds: [buildErrorEmbed("`when` must be between 5 seconds and 30 days from now.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const me = interaction.guild.members.me ?? (await interaction.guild.members.fetchMe().catch(() => null));
    if (!me?.permissions?.has("SendMessages")) {
      await interaction.reply({
        embeds: [buildErrorEmbed("I need permission to send messages in this server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const scheduleId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const store = ensureScheduleStore(interaction.client);

    const timeoutHandle = setTimeout(async () => {
      store.delete(scheduleId);
      const freshChannel = await interaction.client.channels.fetch(targetChannel.id).catch(() => null);
      if (!freshChannel?.isTextBased?.()) return;
      await freshChannel.send({ content: messageContent }).catch(() => null);
    }, deltaMs);

    store.set(scheduleId, {
      id: scheduleId,
      guildId: interaction.guild.id,
      channelId: targetChannel.id,
      authorId: interaction.user.id,
      postAtMs,
      messageContent,
      timeoutHandle
    });

    await interaction.reply({
      embeds: [
        buildSuccessEmbed({
          targetChannel,
          messageContent,
          postAtMs
        })
      ],
      flags: MessageFlags.Ephemeral
    });
  }
};

