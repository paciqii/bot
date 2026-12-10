const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags
} = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { memberHasAdminRole } = require("../utils/adminRole");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildResultEmbed({ targetUser, moderatorUser, reason }) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.warn({ targetUser, moderatorUser, reason }));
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
    .setName(COMMAND_META.warn.name)
    .setDescription(COMMAND_META.warn.description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.warn.options.user.name)
        .setDescription(COMMAND_META.warn.options.user.description)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.warn.options.reason.name)
        .setDescription(COMMAND_META.warn.options.reason.description)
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

    if (!actorMember?.permissions?.has(PermissionFlagsBits.ModerateMembers)) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You are missing the `Moderate Members` permission.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (targetUser.id === interaction.user.id) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You can't warn yourself.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (targetUser.id === interaction.client.user.id) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You can't warn the bot.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
    if (targetMember) {
      if (targetMember.id === guild.ownerId) {
        await interaction.reply({
          embeds: [buildErrorEmbed("You can't warn the server owner.")],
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
    }

    try {
      await targetUser
        .send(PLAIN_TEXT_COPY.commands.warnDm({ moderatorUser: interaction.user, reason }))
        .catch(() => {
        // DM failed, but warn still succeeded
      });

      await interaction.reply({
        embeds: [
          buildResultEmbed({
            targetUser,
            moderatorUser: interaction.user,
            reason
          }).setFooter({ text: EMBED_COPY.shared.footers.default })
        ]
      });
    } catch (error) {
      await interaction.reply({
        embeds: [buildErrorEmbed(`Warn failed: ${error?.message || "unknown error"}`)],
        flags: MessageFlags.Ephemeral
      });
    }
  }
};

