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
const MIN_TIMEOUT_MS = 10 * 1000;
const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

function parseDurationMs(rawValue) {
  const input = String(rawValue || "").trim().toLowerCase();
  if (!input) return null;

  if (/^\d+$/.test(input)) {
    const minutes = Number(input);
    if (!Number.isFinite(minutes) || minutes <= 0) return null;
    return minutes * 60 * 1000;
  }

  const units = { d: 86400000, h: 3600000, m: 60000, s: 1000 };
  const tokenRegex = /(\d+)\s*(d|h|m|s)/g;
  let total = 0;
  let match;

  while ((match = tokenRegex.exec(input))) {
    const amount = Number(match[1]);
    const unit = match[2];
    if (!Number.isFinite(amount) || amount <= 0) return null;
    total += amount * units[unit];
  }

  const leftover = input.replace(tokenRegex, "").replace(/\s+/g, "");
  if (leftover.length > 0 || total <= 0) return null;

  return total;
}

function formatDurationText(durationMs) {
  if (durationMs % 86400000 === 0) return `${durationMs / 86400000}d`;
  if (durationMs % 3600000 === 0) return `${durationMs / 3600000}h`;
  if (durationMs % 60000 === 0) return `${durationMs / 60000}m`;
  return `${Math.floor(durationMs / 1000)}s`;
}

function buildResultEmbed({ targetUser, moderatorUser, reason, durationMs, untilUnix }) {
  return new EmbedBuilder().setColor(THEME_COLOR).setDescription(
    EMBED_COPY.commands.timeout({
      targetUser,
      moderatorUser,
      reason,
      durationText: formatDurationText(durationMs),
      untilUnix
    })
  );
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
    .setName(COMMAND_META.timeout.name)
    .setDescription(COMMAND_META.timeout.description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.timeout.options.user.name)
        .setDescription(COMMAND_META.timeout.options.user.description)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.timeout.options.duration.name)
        .setDescription(COMMAND_META.timeout.options.duration.description)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.timeout.options.reason.name)
        .setDescription(COMMAND_META.timeout.options.reason.description)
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
    const durationInput = interaction.options.getString("duration", true);
    const reason = interaction.options.getString("reason")?.trim() || "no reason provided";

    const durationMs = parseDurationMs(durationInput);
    if (!durationMs || durationMs < MIN_TIMEOUT_MS || durationMs > MAX_TIMEOUT_MS) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Invalid duration. Use between 10s and 28d (e.g. 30m, 2h, 1d).")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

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
        embeds: [buildErrorEmbed("You can't timeout yourself.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (targetUser.id === interaction.client.user.id) {
      await interaction.reply({
        embeds: [buildErrorEmbed("You can't timeout the bot.")],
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
        embeds: [buildErrorEmbed("You can't timeout the server owner.")],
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

    if (!targetMember.moderatable) {
      await interaction.reply({
        embeds: [buildErrorEmbed("I can't timeout that member (role hierarchy or missing bot permission).")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    try {
      await targetMember.timeout(durationMs, `${reason} | by ${interaction.user.tag}`);
      const untilUnix = Math.floor((Date.now() + durationMs) / 1000);

      await interaction.reply({
        embeds: [
          buildResultEmbed({
            targetUser,
            moderatorUser: interaction.user,
            reason,
            durationMs,
            untilUnix
          }).setFooter({ text: EMBED_COPY.shared.footers.default })
        ]
      });
    } catch (error) {
      await interaction.reply({
        embeds: [buildErrorEmbed(`Timeout failed: ${error?.message || "unknown error"}`)],
        flags: MessageFlags.Ephemeral
      });
    }
  }
};

