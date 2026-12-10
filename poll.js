const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require("discord.js");
const { parseDurationMs } = require("../../utils/timeParsing");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const POLL_BUTTON_PREFIX = "poll:vote:";
const MIN_DURATION_MS = 10 * 1000;
const MAX_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.poll.error(message));
}

function ensurePollStore(client) {
  if (!client.activePolls) {
    client.activePolls = new Map();
  }
  return client.activePolls;
}

function buildPollRows(session, disabled = false) {
  const row = new ActionRowBuilder();

  for (let i = 0; i < session.options.length; i += 1) {
    const labelBase = String(session.options[i] || `Option ${i + 1}`).trim();
    const count = session.counts[i] || 0;
    const label = `${labelBase.slice(0, 55)} (${count})`.slice(0, 80);

    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`${POLL_BUTTON_PREFIX}${session.id}:${i}`)
        .setLabel(label)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(disabled)
    );
  }

  return [row];
}

function buildPollEmbed(session, ended = false) {
  const totalVotes = session.counts.reduce((total, value) => total + value, 0);
  const lines = session.options.map((option, index) => {
    const count = session.counts[index] || 0;
    const percent = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
    return EMBED_COPY.commands.poll.voteLine({ option, count, percent });
  });

  const statusLine = EMBED_COPY.commands.poll.statusLine({ ended, endAtMs: session.endAtMs });

  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      EMBED_COPY.commands.poll.body({
        question: session.question,
        hostId: session.hostId,
        statusLine,
        lines,
        totalVotes
      })
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

async function finalizePoll(client, pollId) {
  const store = ensurePollStore(client);
  const session = store.get(pollId);
  if (!session) return;

  if (session.timeoutHandle) {
    clearTimeout(session.timeoutHandle);
    session.timeoutHandle = null;
  }

  const channel = await client.channels.fetch(session.channelId).catch(() => null);
  const message = channel ? await channel.messages.fetch(session.messageId).catch(() => null) : null;

  if (message) {
    await message
      .edit({
        embeds: [buildPollEmbed(session, true)],
        components: buildPollRows(session, true)
      })
      .catch(() => null);
  }

  store.delete(pollId);
}

function queuePollEnd(client, pollId, endAtMs) {
  const waitMs = Math.max(0, endAtMs - Date.now());
  const store = ensurePollStore(client);
  const session = store.get(pollId);
  if (!session) return;

  session.timeoutHandle = setTimeout(() => {
    finalizePoll(client, pollId).catch(() => null);
  }, waitMs);
}

async function handlePollButton(interaction, client) {
  if (!interaction.customId?.startsWith(POLL_BUTTON_PREFIX)) return false;

  const match = interaction.customId.match(/^poll:vote:([^:]+):(\d+)$/);
  if (!match) {
    await interaction.reply({
      embeds: [buildErrorEmbed("Invalid poll interaction.")],
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const pollId = match[1];
  const optionIndex = Number.parseInt(match[2], 10);
  const store = ensurePollStore(client);
  const session = store.get(pollId);

  if (!session) {
    await interaction.reply({
      embeds: [buildErrorEmbed("This poll has already ended.")],
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  if (session.endAtMs && Date.now() >= session.endAtMs) {
    await finalizePoll(client, pollId);
    await interaction.reply({
      embeds: [buildErrorEmbed("This poll has already ended.")],
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= session.options.length) {
    await interaction.reply({
      embeds: [buildErrorEmbed("That option is not available for this poll.")],
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const previousVote = session.voters.get(interaction.user.id);
  if (Number.isInteger(previousVote) && previousVote >= 0 && previousVote < session.counts.length) {
    session.counts[previousVote] = Math.max(0, session.counts[previousVote] - 1);
  }

  session.voters.set(interaction.user.id, optionIndex);
  session.counts[optionIndex] += 1;

  await interaction
    .update({
      embeds: [buildPollEmbed(session, false)],
      components: buildPollRows(session, false)
    })
    .catch(async () => {
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          embeds: [buildErrorEmbed("Could not update poll message.")],
          flags: MessageFlags.Ephemeral
        });
      }
    });

  return true;
}

module.exports = {
  handlePollButton,

  data: new SlashCommandBuilder()
    .setName(COMMAND_META.poll.name)
    .setDescription(COMMAND_META.poll.description)
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.poll.options.question.name)
        .setDescription(COMMAND_META.poll.options.question.description)
        .setRequired(true)
        .setMaxLength(300)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.poll.options.option1.name)
        .setDescription(COMMAND_META.poll.options.option1.description)
        .setRequired(true)
        .setMaxLength(80)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.poll.options.option2.name)
        .setDescription(COMMAND_META.poll.options.option2.description)
        .setRequired(true)
        .setMaxLength(80)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.poll.options.option3.name)
        .setDescription(COMMAND_META.poll.options.option3.description)
        .setRequired(false)
        .setMaxLength(80)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.poll.options.option4.name)
        .setDescription(COMMAND_META.poll.options.option4.description)
        .setRequired(false)
        .setMaxLength(80)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.poll.options.duration.name)
        .setDescription(COMMAND_META.poll.options.duration.description)
        .setRequired(false)
        .setMaxLength(40)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const question = interaction.options.getString("question", true).trim();
    const options = [
      interaction.options.getString("option_1", true).trim(),
      interaction.options.getString("option_2", true).trim(),
      interaction.options.getString("option_3")?.trim(),
      interaction.options.getString("option_4")?.trim()
    ].filter(Boolean);

    const durationInput = interaction.options.getString("duration")?.trim() || "";
    let endAtMs = null;

    if (durationInput) {
      const durationMs = parseDurationMs(durationInput);
      if (!durationMs || durationMs < MIN_DURATION_MS || durationMs > MAX_DURATION_MS) {
        await interaction.reply({
          embeds: [buildErrorEmbed("Invalid `duration`. Use between 10s and 7d (e.g. `30m`, `2h`, `1d`).")],
          flags: MessageFlags.Ephemeral
        });
        return;
      }
      endAtMs = Date.now() + durationMs;
    }

    const pollId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const session = {
      id: pollId,
      guildId: interaction.guild.id,
      channelId: interaction.channel.id,
      messageId: null,
      hostId: interaction.user.id,
      question,
      options,
      counts: options.map(() => 0),
      voters: new Map(),
      endAtMs,
      timeoutHandle: null
    };

    const sentMessage = await interaction.channel
      .send({
        embeds: [buildPollEmbed(session, false)],
        components: buildPollRows(session, false)
      })
      .catch(() => null);

    if (!sentMessage) {
      await interaction.reply({
        embeds: [buildErrorEmbed("I couldn't post the poll in this channel.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    session.messageId = sentMessage.id;
    ensurePollStore(interaction.client).set(pollId, session);

    if (endAtMs) {
      queuePollEnd(interaction.client, pollId, endAtMs);
    }

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(THEME_COLOR)
          .setDescription(
            EMBED_COPY.commands.poll.posted(
              `https://discord.com/channels/${interaction.guild.id}/${interaction.channel.id}/${sentMessage.id}`
            )
          )
          .setFooter({ text: EMBED_COPY.shared.footers.default })
      ],
      flags: MessageFlags.Ephemeral
    });
  }
};

