const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { deleteTicketTosAcceptance, deleteTicketQueueEntry } = require("../services/stateStore");
const { isTicketLikeChannel } = require("../utils/vouchRouting");
const { clearWorkflowState } = require("../utils/ticketOrderWorkflow");
const { refreshTicketStatusPanel } = require("../utils/ticketStatusPanel");
const { SERVER_CONFIG } = require("../config/server");

const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;
const SELLER_ROLE_ID = SERVER_CONFIG.roles.seller;
const TICKET_CONTROL_ROLE_IDS = SERVER_CONFIG.roles.ticketControl;

function interactionMemberHasRole(interaction, roleId) {
  const memberRoles = interaction?.member?.roles;
  if (!memberRoles || !roleId) return false;
  if (Array.isArray(memberRoles)) return memberRoles.includes(roleId);
  if (memberRoles.cache?.has) return memberRoles.cache.has(roleId);
  return false;
}

function canUseTicketControls(interaction) {
  return TICKET_CONTROL_ROLE_IDS.some((roleId) => interactionMemberHasRole(interaction, roleId));
}

function getTargetTicketChannel(interaction) {
  return interaction.options.getChannel(COMMAND_META.ticketClose.options.channel.name) || interaction.channel;
}

async function clearTicketRuntimeState(client, channelId) {
  if (!channelId) return;
  client.ticketFlowByChannel?.delete?.(channelId);
  clearWorkflowState(client, channelId);
  client.tosProcessedChannels?.delete?.(channelId);
  client.ticketTosAcceptedChannels?.delete?.(channelId);
  client.ticketMetaByChannel?.delete?.(channelId);
  await deleteTicketTosAcceptance(channelId).catch(() => null);
  await deleteTicketQueueEntry(channelId).catch(() => null);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.ticketClose.name)
    .setDescription(COMMAND_META.ticketClose.description)
    .setDMPermission(false)
    .addChannelOption((option) =>
      option
        .setName(COMMAND_META.ticketClose.options.channel.name)
        .setDescription(COMMAND_META.ticketClose.options.channel.description)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.ticketClose.options.reason.name)
        .setDescription(COMMAND_META.ticketClose.options.reason.description)
        .setRequired(false)
        .setMaxLength(500)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.ticketClose.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetChannel = getTargetTicketChannel(interaction);
    if (!targetChannel || !isTicketLikeChannel(interaction.client, targetChannel)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.ticketClose.ticketOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!canUseTicketControls(interaction)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.ticketClose.staffOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (targetChannel.deletable === false || typeof targetChannel.delete !== "function") {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.ticketClose.deleteFailed,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const reason = String(
      interaction.options.getString(COMMAND_META.ticketClose.options.reason.name, false) || ""
    ).trim();

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const closeNotice = reason
      ? PLAIN_TEXT_COPY.commands.ticketClose.closingWithReason(interaction.user, reason)
      : PLAIN_TEXT_COPY.commands.ticketClose.closing;

    if (targetChannel.isTextBased?.()) {
      await targetChannel.send({ content: closeNotice }).catch(() => null);
    }

    if (typeof interaction.client.createAndSendTicketTranscript === "function") {
      await interaction.client
        .createAndSendTicketTranscript(targetChannel, {
          closedByUserId: interaction.user.id,
          closedByTag: interaction.user.tag,
          closedAtMs: Date.now(),
          closeReason: reason || null
        })
        .catch((error) => {
          console.warn("[TicketTranscript] Failed to create transcript:", error?.message || error);
        });
    }

    await clearTicketRuntimeState(interaction.client, targetChannel.id);
    await refreshTicketStatusPanel(interaction.client, interaction.guildId).catch(() => null);

    await interaction.editReply({
      content:
        targetChannel.id === interaction.channelId
          ? PLAIN_TEXT_COPY.commands.ticketClose.queuedCurrent
          : PLAIN_TEXT_COPY.commands.ticketClose.queuedTarget(targetChannel)
    });

    setTimeout(() => {
      targetChannel.delete("Ticket closed via slash command").catch(() => null);
    }, reason ? 5000 : 3000);
  }
};
