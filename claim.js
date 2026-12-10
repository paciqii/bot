const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { isTicketLikeChannel, getTicketOwnerId } = require("../utils/vouchRouting");
const { refreshTicketStatusPanel } = require("../utils/ticketStatusPanel");
const { syncWorkflowCreatorFromClaim } = require("../utils/ticketOrderWorkflow");
const { SERVER_CONFIG } = require("../config/server");

const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;
const SELLER_ROLE_ID = SERVER_CONFIG.roles.seller;
const TICKET_CONTROL_ROLE_IDS = SERVER_CONFIG.roles.ticketControl;
const CLAIMED_TOPIC_REGEX = /\bclaimed:(\d{17,20})\b/i;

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

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.claim.name)
    .setDescription(COMMAND_META.claim.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.claim.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!isTicketLikeChannel(interaction.client, interaction.channel)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.claim.ticketOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!canUseTicketControls(interaction)) {
      await interaction.reply({
        content: "Only ticket staff can use this command.",
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const existingMeta = interaction.client.ticketMetaByChannel.get(interaction.channelId) || {};
    if (existingMeta.claimedByUserId === interaction.user.id) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.claim.alreadyClaimed,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    interaction.client.ticketMetaByChannel.set(interaction.channelId, {
      ...existingMeta,
      claimedByUserId: interaction.user.id,
      claimedByTag: interaction.user.tag,
      claimedAtMs: Date.now()
    });

    if (typeof interaction.channel?.setTopic === "function") {
      const currentTopic = String(interaction.channel.topic || "").trim();
      const claimMarker = `claimed:${interaction.user.id}`;
      const nextTopic = CLAIMED_TOPIC_REGEX.test(currentTopic)
        ? currentTopic.replace(CLAIMED_TOPIC_REGEX, claimMarker)
        : [currentTopic, claimMarker].filter(Boolean).join(" ").trim();

      if (nextTopic && nextTopic !== currentTopic) {
        await interaction.channel.setTopic(nextTopic.slice(0, 1024), "Ticket claimed via /claim").catch(() => null);
      }
    }

    syncWorkflowCreatorFromClaim(interaction.client, interaction.channelId);

    const ticketOwnerId = getTicketOwnerId(interaction.client, interaction.channel);
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.claim.claimed(ticketOwnerId ? `<@${ticketOwnerId}>` : "there"),
      allowedMentions: { parse: [], users: ticketOwnerId ? [ticketOwnerId] : [], repliedUser: false }
    });

    await refreshTicketStatusPanel(interaction.client, interaction.guildId).catch(() => null);
  }
};
