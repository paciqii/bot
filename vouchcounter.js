const crypto = require("node:crypto");
const {
  SlashCommandBuilder,
  MessageFlags
} = require("discord.js");
const { COMMAND_META, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const {
  safeInteractionDeferReply,
  safeInteractionReplyOrChannel
} = require("../utils/interactionResponses");
const {
  addSharedVouchTotal,
  assignNextCreatorVouchNumber,
  buildVouchEmbed,
  fetchSharedVouchChannel,
  formatVouchNumber,
  getConfiguredSharedVouchCreators,
  getKnownOverallVouchChannelIds,
  getSharedVouchCreatorByUserId,
  getSharedVouchCreatorByValue,
  getVouchImportDelayMs,
  normalizeUserReference,
  parseVouchMessage,
  resetAllVouchTotals,
  resetSharedVouchTotal,
  setCreatorVouchNumber,
  setSharedVouchTotalTarget,
  sleep,
  syncAllVouchTotals,
  syncSharedVouchTotal
} = require("../utils/vouchSystem");
const {
  findVouchRecordByMessageId,
  loadVouchCounterDocumentsByGuild,
  loadVouchRecordsByGuild,
  upsertVouchRecord
} = require("../services/stateStore");
const { hasMeaningfulText } = require("../utils/contentValidation");

function buildCreatorAutocompleteChoices(focusedValue) {
  const normalizedFocusedValue = String(focusedValue || "").trim().toLowerCase();
  return getConfiguredSharedVouchCreators()
    .filter((entry) => {
      if (!normalizedFocusedValue) return true;
      return entry.aliases.some(
        (alias) => alias.includes(normalizedFocusedValue) || normalizedFocusedValue.includes(alias)
      );
    })
    .slice(0, 25)
    .map((entry) => ({
      name: entry.label,
      value: entry.value
    }));
}

async function downloadAttachmentText(attachment) {
  if (!attachment?.url) return null;

  const response = await fetch(attachment.url).catch(() => null);
  if (!response?.ok) return null;

  return response.text().catch(() => null);
}

function normalizeImportedEntry(entry, fallbackCreator = null) {
  const creatorValue = String(entry?.creator || fallbackCreator || "").trim();
  const creator =
    getSharedVouchCreatorByValue(creatorValue) ||
    getSharedVouchCreatorByUserId(creatorValue) ||
    null;
  const buyerRef = normalizeUserReference(entry?.buyer || entry?.user || "");

  return {
    creator,
    buyerUserId: buyerRef.userId,
    buyerText: buyerRef.buyerText,
    orderType: String(entry?.order || entry?.orderType || entry?.item || "").trim(),
    rate: String(entry?.rate || entry?.rating || "").trim(),
    feedback: String(entry?.feedback || entry?.comments || entry?.review || "").trim()
  };
}

function parseJsonImportText(rawText, fallbackCreator = null) {
  const parsed = JSON.parse(rawText);
  const entries = Array.isArray(parsed) ? parsed : [parsed];
  return entries.map((entry) => normalizeImportedEntry(entry, fallbackCreator));
}

function parseTextImportText(rawText, fallbackCreator = null) {
  const blocks = String(rawText || "")
    .split(/\n\s*\n+/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  return blocks.map((block) => {
    const output = {};
    let currentField = null;

    for (const rawLine of block.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;

      const fieldMatch = line.match(/^(buyer|user|creator|order|item|rate|rating|feedback|comments|review)\s*:\s*(.*)$/i);
      if (fieldMatch) {
        currentField = fieldMatch[1].toLowerCase();
        output[currentField] = (fieldMatch[2] || "").trim();
        continue;
      }

      if (!currentField) continue;
      output[currentField] = [output[currentField], line].filter(Boolean).join(" ").trim();
    }

    return normalizeImportedEntry(output, fallbackCreator);
  });
}

function parseImportedEntries(rawText, fallbackCreator = null) {
  const text = String(rawText || "").trim();
  if (!text) return [];

  if (text.startsWith("[") || text.startsWith("{")) {
    return parseJsonImportText(text, fallbackCreator);
  }

  return parseTextImportText(text, fallbackCreator);
}

function isValidImportedEntry(entry) {
  return Boolean(
    entry?.creator &&
      (entry?.buyerUserId || hasMeaningfulText(entry?.buyerText)) &&
      hasMeaningfulText(entry?.orderType, { minimumAlphanumericCharacters: 2 }) &&
      hasMeaningfulText(entry?.rate) &&
      hasMeaningfulText(entry?.feedback, { minimumAlphanumericCharacters: 2 })
  );
}

async function resetCreatorCountersForAuthoritativeImport(guild) {
  await resetAllVouchTotals(guild).catch(() => null);
}

async function hasPostedSharedVouches(guild) {
  for (const channelId of getKnownOverallVouchChannelIds()) {
    const sharedVouchChannel = await fetchSharedVouchChannel(guild, channelId);
    if (!sharedVouchChannel?.messages?.fetch) continue;

    let before = null;
    let remaining = 300;

    while (remaining > 0) {
      const batch = await sharedVouchChannel.messages
        .fetch(before ? { limit: Math.min(100, remaining), before } : { limit: Math.min(100, remaining) })
        .catch(() => null);
      if (!batch?.size) break;

      for (const message of batch.values()) {
        if (parseVouchMessage(message)) {
          return true;
        }
      }

      const oldest = batch.last();
      if (!oldest?.id || batch.size < Math.min(100, remaining)) {
        break;
      }

      before = oldest.id;
      remaining -= batch.size;
    }
  }

  return false;
}

async function tryEditReply(interaction, payload) {
  return safeInteractionReplyOrChannel(interaction, payload);
}

async function loadCreatorCounterSnapshot(guild) {
  await syncAllVouchTotals(guild).catch(() => null);

  const counterDocs = await loadVouchCounterDocumentsByGuild(guild?.id).catch(() => []);
  const counts = new Map();

  for (const creator of getConfiguredSharedVouchCreators()) {
    const matchingDoc = counterDocs.find(
      (doc) => String(doc?.creatorKey || "").trim().toLowerCase() === creator.value
    );
    counts.set(creator.value, Math.max(0, Number.parseInt(matchingDoc?.totalVouches, 10) || 0));
  }

  return counts;
}

async function persistCreatorCounterSnapshot(guild, counts) {
  for (const creator of getConfiguredSharedVouchCreators()) {
    await setCreatorVouchNumber(guild?.id, creator, counts.get(creator.value) || 0).catch(() => null);
  }

  await syncAllVouchTotals(guild).catch(() => null);
  return syncSharedVouchTotal(guild).catch(() => null);
}

async function postOneVouchWithResolvedNumber(guild, payload, vouchNumber, {
  countOnly = false,
  ticketId = null,
  restoredFromMessageId = null
} = {}) {
  const sharedVouchChannel = await fetchSharedVouchChannel(guild, payload.creator);
  if (!sharedVouchChannel?.isTextBased?.()) {
    return { ok: false, sent: false, recordId: null, vouchNumber: null, totalVouches: null };
  }

  let sentMessage = null;

  if (!countOnly) {
    const embed = buildVouchEmbed({
      creator: payload.creator,
      buyerUserId: payload.buyerUserId,
      buyerText: payload.buyerText,
      orderType: payload.orderType,
      rating: payload.rate,
      feedback: payload.feedback,
      vouchNumber,
      proofUrl: payload.proofUrl || null
    });

    sentMessage = await sharedVouchChannel.send({ embeds: [embed] }).catch(() => null);
    if (!sentMessage) {
      return { ok: false, sent: false, recordId: null, vouchNumber, totalVouches: null };
    }
  }

  const recordId = sentMessage?.id || crypto.randomUUID();
  const saved = await upsertVouchRecord({
    recordId,
    guildId: guild.id,
    channelId: sharedVouchChannel.id,
    messageId: sentMessage?.id || null,
    creatorKey: payload.creator.value,
    creatorName: payload.creator.label,
    creatorUserId: payload.creator.creatorUserId,
    userId: payload.buyerUserId,
    buyerText: payload.buyerText,
    orderType: payload.orderType,
    feedback: payload.feedback,
    comments: payload.feedback,
    rate: payload.rate,
    vouchNumber,
    ticketId: ticketId || null,
    restoredFromMessageId: restoredFromMessageId || null,
    proofUrl: sentMessage?.attachments.first()?.url || payload.proofUrl || null
  }).catch(() => false);

  if (!saved && countOnly) {
    return { ok: false, sent: false, recordId: null, vouchNumber, totalVouches: null };
  }

  return {
    ok: true,
    sent: Boolean(sentMessage),
    recordId,
    messageId: sentMessage?.id || null,
    vouchNumber,
    totalVouches: null,
    channel: sharedVouchChannel
  };
}

async function postOneVouch(guild, payload, {
  countOnly = false,
  ticketId = null,
  restoredFromMessageId = null
} = {}) {
  const sharedVouchChannel = await fetchSharedVouchChannel(guild, payload.creator);
  if (!sharedVouchChannel?.isTextBased?.()) {
    return { ok: false, sent: false, recordId: null, vouchNumber: null, totalVouches: null };
  }

  const numbered = await assignNextCreatorVouchNumber(guild, payload.creator);
  if (!numbered?.ok || !Number.isSafeInteger(numbered.vouchNumber)) {
    return { ok: false, sent: false, recordId: null, vouchNumber: null, totalVouches: null };
  }

  let sentMessage = null;

  if (!countOnly) {
    const embed = buildVouchEmbed({
      creator: payload.creator,
      buyerUserId: payload.buyerUserId,
      buyerText: payload.buyerText,
      orderType: payload.orderType,
      rating: payload.rate,
      feedback: payload.feedback,
      vouchNumber: numbered.vouchNumber,
      proofUrl: payload.proofUrl || null
    });

    sentMessage = await sharedVouchChannel.send({ embeds: [embed] }).catch(() => null);
    if (!sentMessage) {
      return { ok: false, sent: false, recordId: null, vouchNumber: numbered.vouchNumber, totalVouches: numbered.totalVouches };
    }
  }

  const recordId = sentMessage?.id || crypto.randomUUID();
  const saved = await upsertVouchRecord({
    recordId,
    guildId: guild.id,
    channelId: sharedVouchChannel.id,
    messageId: sentMessage?.id || null,
    creatorKey: payload.creator.value,
    creatorName: payload.creator.label,
    creatorUserId: payload.creator.creatorUserId,
    userId: payload.buyerUserId,
    buyerText: payload.buyerText,
    orderType: payload.orderType,
    feedback: payload.feedback,
    comments: payload.feedback,
    rate: payload.rate,
    vouchNumber: numbered.vouchNumber,
    ticketId: ticketId || null,
    restoredFromMessageId: restoredFromMessageId || null,
    proofUrl: sentMessage?.attachments.first()?.url || payload.proofUrl || null
  }).catch(() => false);

  if (!saved) {
    return {
      ok: false,
      sent: Boolean(sentMessage),
      recordId: null,
      vouchNumber: numbered.vouchNumber,
      totalVouches: numbered.totalVouches
    };
  }

  return {
    ok: true,
    sent: Boolean(sentMessage),
    recordId,
    messageId: sentMessage?.id || null,
    vouchNumber: numbered.vouchNumber,
    totalVouches: numbered.totalVouches,
    channel: sharedVouchChannel
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.vouchCounter.name)
    .setDescription(COMMAND_META.vouchCounter.description)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.vouchCounter.subcommands.preview.name)
        .setDescription(COMMAND_META.vouchCounter.subcommands.preview.description)
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.preview.options.total.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.preview.options.total.description)
            .setRequired(true)
            .setMinValue(0)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.vouchCounter.subcommands.add.name)
        .setDescription(COMMAND_META.vouchCounter.subcommands.add.description)
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.add.options.amount.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.add.options.amount.description)
            .setRequired(true)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.vouchCounter.subcommands.set.name)
        .setDescription(COMMAND_META.vouchCounter.subcommands.set.description)
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.set.options.total.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.set.options.total.description)
            .setRequired(true)
            .setMinValue(0)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.vouchCounter.subcommands.setCreator.name)
        .setDescription(COMMAND_META.vouchCounter.subcommands.setCreator.description)
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.setCreator.options.creator.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.setCreator.options.creator.description)
            .setAutocomplete(true)
            .setRequired(true)
        )
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.setCreator.options.total.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.setCreator.options.total.description)
            .setRequired(true)
            .setMinValue(0)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.vouchCounter.subcommands.reset.name)
        .setDescription(COMMAND_META.vouchCounter.subcommands.reset.description)
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.vouchCounter.subcommands.postPast.name)
        .setDescription(COMMAND_META.vouchCounter.subcommands.postPast.description)
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.postPast.options.creator.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.postPast.options.creator.description)
            .setAutocomplete(true)
            .setRequired(true)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.postPast.options.buyer.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.postPast.options.buyer.description)
            .setRequired(true)
            .setMaxLength(200)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.postPast.options.order.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.postPast.options.order.description)
            .setRequired(true)
            .setMaxLength(200)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.postPast.options.rate.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.postPast.options.rate.description)
            .setRequired(true)
            .setMaxLength(50)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.postPast.options.feedback.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.postPast.options.feedback.description)
            .setRequired(true)
            .setMaxLength(1000)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.vouchCounter.subcommands.importFile.name)
        .setDescription(COMMAND_META.vouchCounter.subcommands.importFile.description)
        .addAttachmentOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.importFile.options.file.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.importFile.options.file.description)
            .setRequired(true)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.importFile.options.creator.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.importFile.options.creator.description)
            .setAutocomplete(true)
            .setRequired(false)
        )
        .addBooleanOption((option) =>
          option
            .setName(COMMAND_META.vouchCounter.subcommands.importFile.options.countOnly.name)
            .setDescription(COMMAND_META.vouchCounter.subcommands.importFile.options.countOnly.description)
            .setRequired(false)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.vouchCounter.subcommands.sync.name)
        .setDescription(COMMAND_META.vouchCounter.subcommands.sync.description)
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.vouchCounter.subcommands.restore.name)
        .setDescription(COMMAND_META.vouchCounter.subcommands.restore.description)
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused(true);
    if (focused.name !== "creator") {
      await interaction.respond([]).catch(() => null);
      return;
    }

    await interaction.respond(buildCreatorAutocompleteChoices(focused.value)).catch(() => null);
  },

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.vouchCounter.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand(true);
    const acknowledged = await safeInteractionDeferReply(interaction, {
      flags: MessageFlags.Ephemeral
    });
    if (!acknowledged) return;

    if (subcommand === COMMAND_META.vouchCounter.subcommands.preview.name) {
      const total = interaction.options.getInteger(COMMAND_META.vouchCounter.subcommands.preview.options.total.name, true);
      const { buildSharedVouchChannelName } = require("../utils/vouchSystem");
      await tryEditReply(interaction, {
        content: PLAIN_TEXT_COPY.commands.vouchCounter.preview(buildSharedVouchChannelName(total))
      });
      return;
    }

    if (subcommand === COMMAND_META.vouchCounter.subcommands.add.name) {
      const amount = interaction.options.getInteger(COMMAND_META.vouchCounter.subcommands.add.options.amount.name, true);
      const updated = await addSharedVouchTotal(interaction.guild, amount).catch(() => null);
      await tryEditReply(interaction, {
        content: updated?.ok
          ? PLAIN_TEXT_COPY.commands.vouchCounter.updated(updated.totalVouches)
          : PLAIN_TEXT_COPY.commands.vouchCounter.updateFailed
      });
      return;
    }

    if (subcommand === COMMAND_META.vouchCounter.subcommands.set.name) {
      const total = interaction.options.getInteger(COMMAND_META.vouchCounter.subcommands.set.options.total.name, true);
      const updated = await setSharedVouchTotalTarget(interaction.guild, total).catch(() => null);
      await tryEditReply(interaction, {
        content: updated?.ok
          ? PLAIN_TEXT_COPY.commands.vouchCounter.updated(updated.totalVouches)
          : PLAIN_TEXT_COPY.commands.vouchCounter.updateFailed
      });
      return;
    }

    if (subcommand === COMMAND_META.vouchCounter.subcommands.setCreator.name) {
      const creator = getSharedVouchCreatorByValue(
        interaction.options.getString(COMMAND_META.vouchCounter.subcommands.setCreator.options.creator.name, true)
      );
      if (!creator) {
        await tryEditReply(interaction, { content: PLAIN_TEXT_COPY.commands.vouchCounter.invalidCreator });
        return;
      }

      const total = interaction.options.getInteger(COMMAND_META.vouchCounter.subcommands.setCreator.options.total.name, true);
      const creatorUpdated = await setCreatorVouchNumber(interaction.guildId, creator, total).catch(() => null);
      const updated = creatorUpdated?.ok
        ? await syncSharedVouchTotal(interaction.guild, creator).catch(() => null)
        : null;

      await tryEditReply(interaction, {
        content: updated?.ok
          ? PLAIN_TEXT_COPY.commands.vouchCounter.creatorUpdated(
              creator.label,
              total,
              updated.totalVouches
            )
          : PLAIN_TEXT_COPY.commands.vouchCounter.updateFailed
      });
      return;
    }

    if (subcommand === COMMAND_META.vouchCounter.subcommands.reset.name) {
      const updated = await resetSharedVouchTotal(interaction.guild).catch(() => null);
      await tryEditReply(interaction, {
        content: updated?.ok
          ? PLAIN_TEXT_COPY.commands.vouchCounter.updated(updated.totalVouches)
          : PLAIN_TEXT_COPY.commands.vouchCounter.updateFailed
      });
      return;
    }

    if (subcommand === COMMAND_META.vouchCounter.subcommands.postPast.name) {
      const creator = getSharedVouchCreatorByValue(
        interaction.options.getString(COMMAND_META.vouchCounter.subcommands.postPast.options.creator.name, true)
      );
      if (!creator) {
        await tryEditReply(interaction, { content: PLAIN_TEXT_COPY.commands.vouchCounter.invalidCreator });
        return;
      }

      const buyerValue = interaction.options.getString(COMMAND_META.vouchCounter.subcommands.postPast.options.buyer.name, true);
      const buyerRef = normalizeUserReference(buyerValue);
      const orderType = interaction.options.getString(COMMAND_META.vouchCounter.subcommands.postPast.options.order.name, true).trim();
      const rate = interaction.options.getString(COMMAND_META.vouchCounter.subcommands.postPast.options.rate.name, true).trim();
      const feedback = interaction.options.getString(COMMAND_META.vouchCounter.subcommands.postPast.options.feedback.name, true).trim();

      const invalidFields = [
        !buyerRef.userId && !hasMeaningfulText(buyerRef.buyerText) ? "buyer" : null,
        !hasMeaningfulText(orderType, { minimumAlphanumericCharacters: 2 }) ? "order" : null,
        !hasMeaningfulText(rate) ? "rate" : null,
        !hasMeaningfulText(feedback, { minimumAlphanumericCharacters: 2 }) ? "feedback" : null
      ].filter(Boolean);
      if (invalidFields.length) {
        await tryEditReply(interaction, {
          content: PLAIN_TEXT_COPY.commands.vouchCounter.invalidEntryFields(invalidFields)
        });
        return;
      }

      const posted = await postOneVouch(interaction.guild, {
        creator,
        buyerUserId: buyerRef.userId,
        buyerText: buyerRef.buyerText,
        orderType,
        rate,
        feedback
      });

      if (!posted.ok) {
        await tryEditReply(interaction, { content: PLAIN_TEXT_COPY.commands.vouchCounter.sharedChannelMissing });
        return;
      }

      await tryEditReply(interaction, {
        content: PLAIN_TEXT_COPY.commands.vouchCounter.updated(Number.parseInt(posted.totalVouches, 10) || 0)
      });
      return;
    }

    if (subcommand === COMMAND_META.vouchCounter.subcommands.importFile.name) {
      const attachment = interaction.options.getAttachment(COMMAND_META.vouchCounter.subcommands.importFile.options.file.name, true);
      const fallbackCreator = interaction.options.getString(COMMAND_META.vouchCounter.subcommands.importFile.options.creator.name) || null;
      const countOnly = interaction.options.getBoolean(COMMAND_META.vouchCounter.subcommands.importFile.options.countOnly.name) === true;

      const rawText = await downloadAttachmentText(attachment);
      if (!rawText) {
        await tryEditReply(interaction, { content: PLAIN_TEXT_COPY.commands.vouchCounter.invalidFile });
        return;
      }

      let parsedEntries = [];
      try {
        parsedEntries = parseImportedEntries(rawText, fallbackCreator).filter(isValidImportedEntry);
      } catch {
        parsedEntries = [];
      }

      if (!parsedEntries.length) {
        await tryEditReply(interaction, { content: PLAIN_TEXT_COPY.commands.vouchCounter.parseFailed });
        return;
      }

      const existingRecords = await loadVouchRecordsByGuild(interaction.guildId).catch(() => []);
      const hasPostedRecords = existingRecords.some((record) => String(record?.messageId || "").trim());
      const hasPostedMessages = hasPostedRecords ? true : await hasPostedSharedVouches(interaction.guild);
      if (!hasPostedMessages) {
        await resetCreatorCountersForAuthoritativeImport(interaction.guild).catch(() => null);
      }

      const delayMs = getVouchImportDelayMs();
      if (!countOnly && parsedEntries.length > 1) {
        await tryEditReply(interaction, {
          content: PLAIN_TEXT_COPY.commands.vouchCounter.importStarted(parsedEntries.length, delayMs)
        });
      }

      const creatorCounts = await loadCreatorCounterSnapshot(interaction.guild);
      let processedCount = 0;
      let failedCount = 0;
      for (let index = 0; index < parsedEntries.length; index += 1) {
        const entry = parsedEntries[index];
        const nextVouchNumber = (creatorCounts.get(entry.creator.value) || 0) + 1;
        const posted = await postOneVouchWithResolvedNumber(
          interaction.guild,
          entry,
          nextVouchNumber,
          { countOnly }
        );
        if (posted.ok) {
          creatorCounts.set(entry.creator.value, nextVouchNumber);
          processedCount += 1;
        } else {
          failedCount += 1;
        }

        if (!countOnly && (processedCount === parsedEntries.length || processedCount % 5 === 0)) {
          await tryEditReply(interaction, {
            content: PLAIN_TEXT_COPY.commands.vouchCounter.importProgress(processedCount, parsedEntries.length)
          });
        }

        if (!countOnly && index < parsedEntries.length - 1) {
          await sleep(delayMs);
        }
      }

      const updated = await persistCreatorCounterSnapshot(interaction.guild, creatorCounts).catch(() => null);
      await tryEditReply(interaction, {
        content:
          failedCount > 0
            ? `${PLAIN_TEXT_COPY.commands.vouchCounter.imported(processedCount, countOnly)} Failed: **${failedCount}**. Totals synced.`
            : `${PLAIN_TEXT_COPY.commands.vouchCounter.imported(processedCount, countOnly)} Totals synced.`
      });
      return;
    }

      if (subcommand === COMMAND_META.vouchCounter.subcommands.sync.name) {
      const scanChannels = [];
      for (const channelId of getKnownOverallVouchChannelIds()) {
        const channel = await fetchSharedVouchChannel(interaction.guild, channelId);
        if (channel?.isTextBased?.()) scanChannels.push(channel);
      }

      if (!scanChannels.length) {
        await tryEditReply(interaction, { content: PLAIN_TEXT_COPY.commands.vouchCounter.sharedChannelMissing });
        return;
      }

      const parsedMessages = [];
      for (const sharedVouchChannel of scanChannels) {
        let before = null;

        while (true) {
          const batch = await sharedVouchChannel.messages
            .fetch(before ? { limit: 100, before } : { limit: 100 })
            .catch(() => null);
          if (!batch?.size) break;

          for (const message of batch.values()) {
            const parsed = parseVouchMessage(message);
            if (!parsed) continue;

            const creator =
              getSharedVouchCreatorByUserId(parsed.creatorUserId) ||
              getSharedVouchCreatorByValue(parsed.creatorDisplay) ||
              null;
            if (!creator) continue;

            parsedMessages.push({
              channel: sharedVouchChannel,
              message,
              parsed,
              creator
            });
          }

          if (batch.size < 100) break;
          const oldest = batch.last();
          if (!oldest?.id) break;
          before = oldest.id;
        }
      }

      if (!parsedMessages.length) {
        await tryEditReply(interaction, {
          content: PLAIN_TEXT_COPY.commands.vouchCounter.synced(0)
        });
        return;
      }

      const creatorMaxMap = new Map();
      let savedCount = 0;
      for (const entry of parsedMessages) {
        const existing = await findVouchRecordByMessageId(interaction.guildId, entry.message.id).catch(() => null);
        if (!existing) {
          const saved = await upsertVouchRecord({
            recordId: entry.message.id,
            guildId: interaction.guildId,
            channelId: entry.channel.id,
            messageId: entry.message.id,
            creatorKey: entry.creator.value,
            creatorName: entry.creator.label,
            creatorUserId: entry.creator.creatorUserId,
            userId: entry.parsed.buyerUserId,
            buyerText: entry.parsed.buyerText,
            orderType: entry.parsed.orderType,
            feedback: entry.parsed.feedback,
            comments: entry.parsed.feedback,
            rate: entry.parsed.rate,
            vouchNumber: entry.parsed.vouchNumber,
            ticketId: null,
            proofUrl: entry.parsed.proofUrl,
            createdAtMs: entry.message.createdTimestamp
          }).catch(() => false);
          if (saved) savedCount += 1;
        }

        const previousMax = creatorMaxMap.get(entry.creator.value) || 0;
        creatorMaxMap.set(entry.creator.value, Math.max(previousMax, entry.parsed.vouchNumber));
      }

      for (const creator of getConfiguredSharedVouchCreators()) {
        const maxNumber = creatorMaxMap.get(creator.value) || 0;
        await setCreatorVouchNumber(interaction.guildId, creator, maxNumber).catch(() => null);
      }

      for (const channelId of getKnownOverallVouchChannelIds()) {
        const channelTotal = getConfiguredSharedVouchCreators()
          .filter((creator) => creator.overallChannelId === channelId)
          .reduce((sum, creator) => sum + (creatorMaxMap.get(creator.value) || 0), 0);
        await setSharedVouchTotalTarget(interaction.guild, channelTotal, channelId).catch(() => null);
      }

      await tryEditReply(interaction, {
        content: PLAIN_TEXT_COPY.commands.vouchCounter.synced(savedCount)
      });
      return;
    }

    if (subcommand === COMMAND_META.vouchCounter.subcommands.restore.name) {
      const records = await loadVouchRecordsByGuild(interaction.guildId);
      let restoredCount = 0;
      const delayMs = getVouchImportDelayMs();

      if (records.length > 1) {
        await tryEditReply(interaction, {
          content: PLAIN_TEXT_COPY.commands.vouchCounter.restoreStarted(records.length, delayMs)
        });
      }

      for (let index = 0; index < records.length; index += 1) {
        const record = records[index];
        const creator =
          getSharedVouchCreatorByValue(record.creatorKey) ||
          getSharedVouchCreatorByUserId(record.creatorUserId) ||
          null;
        if (!creator) continue;

        const sharedVouchChannel = await fetchSharedVouchChannel(interaction.guild, creator);
        if (!sharedVouchChannel?.isTextBased?.()) {
          continue;
        }

        if (record?.messageId) {
          const existingMessage = await sharedVouchChannel.messages.fetch(record.messageId).catch(() => null);
          if (existingMessage) continue;
        }

        const embed = buildVouchEmbed({
          creator,
          buyerUserId: record.userId,
          buyerText: record.buyerText,
          orderType: record.orderType,
          rating: record.rate,
          feedback: record.feedback || record.comments,
          vouchNumber: record.vouchNumber,
          proofUrl: record.proofUrl || null
        });

        const sent = await sharedVouchChannel.send({ embeds: [embed] }).catch(() => null);
        if (!sent) continue;

        const saved = await upsertVouchRecord({
          recordId: record._id,
          guildId: interaction.guildId,
          channelId: sharedVouchChannel.id,
          messageId: sent.id,
          creatorKey: creator.value,
          creatorName: creator.label,
          creatorUserId: creator.creatorUserId,
          userId: record.userId,
          buyerText: record.buyerText,
          orderType: record.orderType,
          feedback: record.feedback || record.comments,
          comments: record.feedback || record.comments,
          rate: record.rate,
          vouchNumber: record.vouchNumber,
          ticketId: record.ticketId,
          restoredFromMessageId: record.messageId || record.restoredFromMessageId || null,
          proofUrl: record.proofUrl || null,
          createdAtMs: Number.parseInt(record.createdAtMs, 10) || Date.now()
        }).catch(() => false);

        if (saved) {
          restoredCount += 1;
          if (restoredCount === records.length || restoredCount % 5 === 0) {
            await tryEditReply(interaction, {
              content: PLAIN_TEXT_COPY.commands.vouchCounter.restoreProgress(restoredCount, records.length)
            });
          }
          if (index < records.length - 1) {
            await sleep(delayMs);
          }
        }
      }

      await syncAllVouchTotals(interaction.guild).catch(() => null);

      await tryEditReply(interaction, {
        content:
          restoredCount > 0
            ? PLAIN_TEXT_COPY.commands.vouchCounter.restored(restoredCount)
            : PLAIN_TEXT_COPY.commands.vouchCounter.nothingToRestore
      });
    }
  }
};
