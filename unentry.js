const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const giveawayModule = require("./giveaway");
const { COMMAND_META, PLAIN_TEXT_COPY } = require("../constants/editableContent");

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.unentry.name)
    .setDescription(COMMAND_META.unentry.description)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.unentry.options.user.name)
        .setDescription(COMMAND_META.unentry.options.user.description)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.unentry.options.giveawayId.name)
        .setDescription(COMMAND_META.unentry.options.giveawayId.description)
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.unentry.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const member =
      interaction.member?.roles?.cache
        ? interaction.member
        : await interaction.guild?.members.fetch(interaction.user.id).catch(() => null);

    const allowedRoleIds = Array.isArray(giveawayModule.GIVEAWAY_ALLOWED_ROLE_IDS)
      ? giveawayModule.GIVEAWAY_ALLOWED_ROLE_IDS
      : [];
    const canManageGiveaway = require("../utils/adminRole").memberHasAdminRole(member) ||
      allowedRoleIds.some((roleId) => member?.roles?.cache?.has(roleId));

    if (!canManageGiveaway) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.unentry.noPermission,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetUser = interaction.options.getUser("user", true);
    const giveawayId = interaction.options.getString("giveaway_id")?.trim() || null;

    const result = await giveawayModule.removeEntrantFromGiveaway(interaction.client, {
      userId: targetUser.id,
      channelId: interaction.channelId,
      giveawayMessageId: giveawayId
    });

    if (!result?.ok) {
      if (result?.reason === "not_found") {
        await interaction.reply({
          content: PLAIN_TEXT_COPY.commands.unentry.notFound,
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (result?.reason === "ended") {
        await interaction.reply({
          content: PLAIN_TEXT_COPY.commands.unentry.ended,
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (result?.reason === "not_entered") {
        await interaction.reply({
          content: PLAIN_TEXT_COPY.commands.unentry.notEntered(targetUser),
          flags: MessageFlags.Ephemeral,
          allowedMentions: { users: [targetUser.id], roles: [] }
        });
        return;
      }

      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.unentry.genericFailure,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.unentry.removed({
        targetUser,
        giveawayMessageId: result.giveawayMessageId,
        removedTickets: result.removedTickets
      }),
      flags: MessageFlags.Ephemeral,
      allowedMentions: { users: [targetUser.id], roles: [] }
    });
  }
};
