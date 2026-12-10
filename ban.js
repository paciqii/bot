const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags
} = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");
const { memberHasAdminRole } = require("../utils/adminRole");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildResultEmbed({ targetUser, moderatorUser, reason, deleteDays }) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.ban({ targetUser, moderatorUser, reason, deleteDays }));
}

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.moderationError(message));
}

function canModerateTarget(actorMember, targetMember) {
  if (!actorMember || !targetMember) return false;
  if (actorMember.id === actorMember.guild.ownerId) return true;
  return actorMember.roles.highest.position > targetMember.roles.highest.position;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.ban.name)
    .setDescription(COMMAND_META.ban.description)
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.ban.options.user.name)
        .setDescription(COMMAND_META.ban.options.user.description)
        .setRequired(true)
    )
    .addIntegerOption((option) =>
      option
        .setName(COMMAND_META.ban.options.deleteDays.name)
        .setDescription(COMMAND_META.ban.options.deleteDays.description)
        .setRequired(false)
        .setMinValue(0)
        .setMaxValue(7)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.ban.options.reason.name)
        .setDescription(COMMAND_META.ban.options.reason.description)
        .setRequired(false)
        .setMaxLength(300)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const guild = interaction.guild;
    const targetUser = interaction.options.getUser("user", true);
    const deleteDays = interaction.options.getInteger("delete_days") ?? 0;
    const reason = interaction.options.getString("reason")?.trim() || "no reason provided";

    const actorMember =
      interaction.member?.roles?.cache
        ? interaction.member
        : await guild.members.fetch(interaction.user.id).catch(() => null);

    if (!actorMember?.permissions?.has(PermissionFlagsBits.BanMembers)) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You are missing the `Ban Members` permission.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (targetUser.id === interaction.user.id) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You can't ban yourself.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (targetUser.id === interaction.client.user.id) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You can't ban the bot.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
    if (targetMember) {
      if (targetMember.id === guild.ownerId) {
        await interaction.reply({
          embeds: [buildErrorEmbed("You can't ban the server owner.")],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (memberHasAdminRole(targetMember)) {
        await interaction.reply({
          embeds: [buildErrorEmbed("That member has the admin role and is immune to moderation.")],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (!canModerateTarget(actorMember, targetMember)) {
        await interaction.reply({
          embeds: [buildErrorEmbed("Your highest role must be above the target's highest role.")],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (!targetMember.bannable) {
        await interaction.reply({
          embeds: [buildErrorEmbed("I can't ban that member (role hierarchy or missing bot permission).")],
          flags: MessageFlags.Ephemeral
        });
        return;
      }
    }

    try {
      await guild.members.ban(targetUser.id, {
        reason: `${reason} | by ${interaction.user.tag}`,
        deleteMessageSeconds: deleteDays * 24 * 60 * 60
      });

      await interaction.reply({
        embeds: [
          buildResultEmbed({
            targetUser,
            moderatorUser: interaction.user,
            reason,
            deleteDays
          }).setFooter({ text: EMBED_COPY.shared.footers.default })
        ]
      });
    } catch (error) {
      await interaction.reply({
        embeds: [buildErrorEmbed(`Ban failed: ${error?.message || "unknown error"}`)],
        flags: MessageFlags.Ephemeral
      });
    }
  }
};

