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

function buildResultEmbed({ action, targetUser, moderatorUser, reason, extraLine }) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.kick({ action, targetUser, moderatorUser, reason, extraLine }));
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
    .setName(COMMAND_META.kick.name)
    .setDescription(COMMAND_META.kick.description)
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.kick.options.user.name)
        .setDescription(COMMAND_META.kick.options.user.description)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.kick.options.reason.name)
        .setDescription(COMMAND_META.kick.options.reason.description)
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
    const reason = interaction.options.getString("reason")?.trim() || "no reason provided";

    const actorMember =
      interaction.member?.roles?.cache
        ? interaction.member
        : await guild.members.fetch(interaction.user.id).catch(() => null);

    if (!actorMember?.permissions?.has(PermissionFlagsBits.KickMembers)) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You are missing the `Kick Members` permission.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (targetUser.id === interaction.user.id) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You can't kick yourself.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (targetUser.id === interaction.client.user.id) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You can't kick the bot.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
    if (!targetMember) {
      await interaction.reply({
        embeds: [buildErrorEmbed("That user is not currently in this server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (targetMember.id === guild.ownerId) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You can't kick the server owner.")],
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

    if (!targetMember.kickable) {
      await interaction.reply({
        embeds: [buildErrorEmbed("I can't kick that member (role hierarchy or missing bot permission).")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    try {
      await targetMember.kick(`${reason} | by ${interaction.user.tag}`);
      await interaction.reply({
        embeds: [
          buildResultEmbed({
            action: "kick",
            targetUser,
            moderatorUser: interaction.user,
            reason
          }).setFooter({ text: EMBED_COPY.shared.footers.default })
        ]
      });
    } catch (error) {
      await interaction.reply({
        embeds: [buildErrorEmbed(`Kick failed: ${error?.message || "unknown error"}`)],
        flags: MessageFlags.Ephemeral
      });
    }
  }
};

