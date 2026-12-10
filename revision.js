const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const {
  COMMAND_META,
  PLAIN_TEXT_COPY,
  REVISION_PREVIEW_EMBED_TEXT
} = require("../constants/editableContent");
const { isTicketLikeChannel, getTicketOwnerId } = require("../utils/vouchRouting");
const { loadBestOrderValuesForTicket } = require("./order");
const { getWorkflowState } = require("../utils/ticketOrderWorkflow");
const { SERVER_CONFIG } = require("../config/server");

const THEME_COLOR = 0xffedfa;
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

function buildRevisionEmbed({ user, order }) {
  return new EmbedBuilder().setColor(THEME_COLOR).setDescription(REVISION_PREVIEW_EMBED_TEXT({ user, order }));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.revision.name)
    .setDescription(COMMAND_META.revision.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.revision.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!isTicketLikeChannel(interaction.client, interaction.channel)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.revision.ticketOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!canUseTicketControls(interaction)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.revision.staffOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply();
    const ownerId = getTicketOwnerId(interaction.client, interaction.channel);
    const workflow = getWorkflowState(interaction.client, interaction.channelId);
    const values = await loadBestOrderValuesForTicket(interaction.channel, {
      targetUserId: ownerId,
      fallbackOrderDetails: workflow?.itemsOrdered
    }).catch(() => null);
    const order = String(values?.orderDetails || workflow?.itemsOrdered || "N/A").trim() || "N/A";
    await interaction.editReply({
      embeds: [buildRevisionEmbed({ user: ownerId ? `<@${ownerId}>` : "unknown", order })],
      allowedMentions: { parse: [] }
    });
  }
};
