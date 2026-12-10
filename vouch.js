const {
  SlashCommandBuilder,
  MessageFlags
} = require("discord.js");
const { COMMAND_META, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const {
  getTicketOwnerId,
  isTicketLikeChannel,
  resolveClaimedVouchCreator
} = require("../utils/vouchRouting");
const {
  assignNextCreatorVouchNumber,
  buildSavedProofAttachment,
  buildVouchEmbed,
  fetchSharedVouchChannel,
  getCustomerRoleCheckResult,
  getSharedVouchCreatorByUserId,
  getSharedVouchCreatorByValue,
  guessOrderFromTicket
} = require("../utils/vouchSystem");
const {
  loadTicketQueueEntry,
  loadVouchRecordsByGuild,
  upsertVouchRecord
} = require("../services/stateStore");
const { buildFinishedReceiptEmbedFromTicket, loadBestOrderValuesForTicket } = require("./order");
const { hasMeaningfulText } = require("../utils/contentValidation");

const RECOVERABLE_ORDER_BY_USER_ID = Object.freeze({
  "1415478250376921088": "1x necklace",
  "886773240855429191": "nitro"
});

function getConsumedRecoveryUsers(client) {
  if (!client) return new Set();
  if (!client.consumedVouchOrderRecoveryUsers) {
    client.consumedVouchOrderRecoveryUsers = new Set();
  }
  return client.consumedVouchOrderRecoveryUsers;
}

function isImageAttachment(attachment) {
  if (!attachment?.url) return false;
  if (attachment.contentType) return attachment.contentType.startsWith("image/");
  return /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(attachment.url);
}

function normalizeOrderCandidate(value) {
  if (typeof value !== "string") return null;

  const normalized = value.trim();
  if (!normalized) return null;

  const normalizedLower = normalized.toLowerCase();
  if (["n/a", "na", "null", "undefined"].includes(normalizedLower)) return null;

  return hasMeaningfulText(normalized, { minimumAlphanumericCharacters: 2 })
    ? normalized
    : null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.vouch.name)
    .setDescription(COMMAND_META.vouch.description)
    .setDefaultMemberPermissions(null)
    .addIntegerOption((option) =>
      option
        .setName(COMMAND_META.vouch.options.rating.name)
        .setDescription(COMMAND_META.vouch.options.rating.description)
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(10)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.vouch.options.review.name)
        .setDescription(COMMAND_META.vouch.options.review.description)
        .setRequired(true)
        .setMaxLength(800)
    )
    .addAttachmentOption((option) =>
      option
        .setName(COMMAND_META.vouch.options.proof.name)
        .setDescription(COMMAND_META.vouch.options.proof.description)
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.vouch.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!isTicketLikeChannel(interaction.client, interaction.channel)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.vouch.ticketOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const ticketOwnerId = getTicketOwnerId(interaction.client, interaction.channel);
    if (ticketOwnerId && interaction.user.id !== ticketOwnerId) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.vouch.ticketOwnerOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const roleCheck = getCustomerRoleCheckResult(interaction.member);
    if (roleCheck.required && !roleCheck.hasRole) {
      await interaction.reply({
        content:
          PLAIN_TEXT_COPY.commands.vouch.no_customer_role ||
          PLAIN_TEXT_COPY.commands.vouch.noCustomerRole ||
          "You need the customer role before you can submit a vouch here.",
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const claimedCreatorRaw = await resolveClaimedVouchCreator(
      interaction.client,
      interaction.guild,
      interaction.channel
    ).catch(() => null);
    const claimedCreator = claimedCreatorRaw
      ? getSharedVouchCreatorByValue(claimedCreatorRaw.value) ||
        getSharedVouchCreatorByUserId(claimedCreatorRaw.userIds?.[0] || null)
      : null;
    const targetCreator = claimedCreator;

    if (!targetCreator) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.vouch.claimRequired,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const rating = interaction.options.getInteger(COMMAND_META.vouch.options.rating.name, true);
    const review = String(
      interaction.options.getString(COMMAND_META.vouch.options.review.name, true) || ""
    ).trim();
    const proofAttachment = interaction.options.getAttachment(COMMAND_META.vouch.options.proof.name);

    if (!hasMeaningfulText(review, { minimumAlphanumericCharacters: 2 })) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.vouch.invalidReview,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (proofAttachment && !isImageAttachment(proofAttachment)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.vouch.invalidProof,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetChannel = await fetchSharedVouchChannel(interaction.guild, targetCreator);
    if (!targetChannel?.isTextBased?.()) {
      await interaction.editReply({
        content: PLAIN_TEXT_COPY.commands.vouch.invalidCreatorChannel(targetCreator.label)
      });
      return;
    }

    const resolvedOrderValues = await loadBestOrderValuesForTicket(interaction.channel, {
      targetUserId: ticketOwnerId
    }).catch(() => null);
    const resolvedOrderDetails = normalizeOrderCandidate(resolvedOrderValues?.orderDetails);
    const guessedOrderDetails = resolvedOrderDetails
      ? null
      : normalizeOrderCandidate(
          await guessOrderFromTicket(interaction.channel, ticketOwnerId).catch(() => null)
        );
    let recoveredOrderDetails = null;
    const recoveryCandidate = normalizeOrderCandidate(
      RECOVERABLE_ORDER_BY_USER_ID[interaction.user.id]
    );
    if (
      !resolvedOrderDetails &&
      !guessedOrderDetails &&
      recoveryCandidate &&
      !getConsumedRecoveryUsers(interaction.client).has(interaction.user.id)
    ) {
      const previousRecoveryVouches = await loadVouchRecordsByGuild(interaction.guildId, {
        userId: interaction.user.id,
        usedRecoveryOrder: true
      }).catch(() => []);
      if (!previousRecoveryVouches.length) recoveredOrderDetails = recoveryCandidate;
    }
    const orderType = resolvedOrderDetails || guessedOrderDetails || recoveredOrderDetails;

    const savedQueueEntry = await loadTicketQueueEntry(interaction.channelId).catch(() => null);
    const savedOrderStatus = String(savedQueueEntry?.orderStatus || "").trim().toLowerCase();
    const orderIsFinished =
      ["completed", "done", "finished"].includes(savedOrderStatus) ||
      Boolean(recoveredOrderDetails);
    if (!orderIsFinished) {
      await interaction.editReply({
        content: PLAIN_TEXT_COPY.commands.vouch.orderNotFinished
      });
      return;
    }

    if (!orderType) {
      await interaction.editReply({
        content: PLAIN_TEXT_COPY.commands.vouch.invalidOrderDetails
      });
      return;
    }

    const savedProof = proofAttachment ? await buildSavedProofAttachment(proofAttachment) : null;
    const embed = buildVouchEmbed({
      creator: targetCreator,
      buyerUserId: interaction.user.id,
      buyerText: interaction.user.username,
      orderType,
      rating: `${rating}/10`,
      feedback: review,
      proofAttachmentName: savedProof?.filename || null,
      proofUrl: savedProof ? null : proofAttachment?.url || null
    });

    const sent = await targetChannel
      .send({
        embeds: [embed],
        files: savedProof ? [savedProof.attachment] : []
      })
      .catch(() => null);

    if (!sent) {
      await interaction.editReply({
        content: PLAIN_TEXT_COPY.commands.vouch.sendFailed
      });
      return;
    }

    // The vouch itself is the important operation. Counter/database issues should
    // never prevent a valid vouch from being posted to the configured channel.
    const numbered = await assignNextCreatorVouchNumber(interaction.guild, targetCreator).catch(
      () => null
    );
    const vouchNumber =
      numbered?.ok && Number.isSafeInteger(numbered.vouchNumber)
        ? numbered.vouchNumber
        : null;

    await upsertVouchRecord({
      recordId: sent.id,
      guildId: interaction.guildId,
      channelId: targetChannel.id,
      messageId: sent.id,
      creatorKey: targetCreator.value,
      creatorName: targetCreator.label,
      creatorUserId: targetCreator.creatorUserId,
      userId: interaction.user.id,
      buyerText: interaction.user.username,
      orderType,
      feedback: review,
      comments: review,
      rate: `${rating}/10`,
      vouchNumber,
      ticketId: interaction.channelId,
      usedRecoveryOrder: Boolean(recoveredOrderDetails),
      proofUrl: sent.attachments.first()?.url || proofAttachment?.url || null
    }).catch(() => false);

    if (recoveredOrderDetails) {
      getConsumedRecoveryUsers(interaction.client).add(interaction.user.id);
    }

    const receiptEmbed = await buildFinishedReceiptEmbedFromTicket(interaction.channel, {
      targetUserId: ticketOwnerId,
      fallbackOrderDetails: orderType
    }).catch(() => null);

    if (receiptEmbed) {
      if (interaction.channel?.send) {
        await interaction.channel
          .send({
            content: `<@${interaction.user.id}>`,
            embeds: [receiptEmbed],
            allowedMentions: { users: [interaction.user.id], roles: [], repliedUser: false }
          })
          .catch(() => null);
      }

      await interaction.user
        .send({
          embeds: [receiptEmbed]
        })
        .catch(() => null);
    }

    await interaction.editReply({
      content: PLAIN_TEXT_COPY.commands.vouch.sent(targetChannel, targetCreator.label)
    });
  }
};
