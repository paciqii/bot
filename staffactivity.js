const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const {
  getUserMessageStats,
  getUserRecentMessageActivity,
  getMessageCountLeaderboard
} = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { memberHasAdminRole } = require("../utils/adminRole");
const {
  ADMIN_ROLE_ID,
  STAFF_POINTS_PER_MESSAGE,
  memberHasTrackedStaffRole,
  resolveActivityLevel,
  sortStaffActivityRows,
  buildStaffPoints
} = require("../utils/staffActivity");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.staffActivityError(message));
}

function buildNextRankGoal(staffRows, rankIndex) {
  if (rankIndex <= 0) {
    return "already holding #1 ♡";
  }

  const currentEntry = staffRows[rankIndex];
  const higherEntry = staffRows[rankIndex - 1];
  if (!currentEntry || !higherEntry) {
    return "keep chatting to climb higher ♡";
  }

  const messagesNeeded = Math.max(1, higherEntry.messageCount - currentEntry.messageCount + 1);
  const pointsNeeded = messagesNeeded * STAFF_POINTS_PER_MESSAGE;
  return `${messagesNeeded.toLocaleString()} more msgs (${pointsNeeded.toLocaleString()} pts) to pass <@${higherEntry.userId}>`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.staffActivity.name)
    .setDescription(COMMAND_META.staffActivity.description)
    .addUserOption((option) =>
      option
        .setName(COMMAND_META.staffActivity.options.user.name)
        .setDescription(COMMAND_META.staffActivity.options.user.description)
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.staffActivity.inGuildOnly)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply();

    const targetUser = interaction.options.getUser(COMMAND_META.staffActivity.options.user.name) || interaction.user;
    const callerIsAdmin = memberHasAdminRole(interaction.member);
    if (targetUser.id !== interaction.user.id && !callerIsAdmin) {
      await interaction.editReply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.staffActivity.otherUserRequiresAdmin)]
      });
      return;
    }

    const targetMember =
      (await interaction.guild.members.fetch(targetUser.id).catch(() => null)) ||
      interaction.guild.members.cache.get(targetUser.id) ||
      null;

    if (!memberHasTrackedStaffRole(targetMember)) {
      await interaction.editReply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.staffActivity.notTrackedStaff(targetUser))]
      });
      return;
    }

    const fetchedMembers =
      (await interaction.guild.members.fetch().catch(() => null)) || interaction.guild.members.cache;
    const staffIds = new Set();

    for (const member of fetchedMembers.values()) {
      if (memberHasTrackedStaffRole(member)) {
        staffIds.add(member.id);
      }
    }

    staffIds.add(targetUser.id);

    const [stats, recentActivity, messageCountRows] = await Promise.all([
      getUserMessageStats(interaction.guild.id, targetUser.id),
      getUserRecentMessageActivity(interaction.guild.id, targetUser.id),
      getMessageCountLeaderboard(interaction.guild.id, 0)
    ]).catch(() => [null, null, null]);

    if (!stats || !recentActivity || !messageCountRows) {
      await interaction.editReply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.staffActivity.loadFailed)]
      });
      return;
    }

    const rowByUserId = new Map(messageCountRows.map((row) => [String(row.userId || ""), row]));
    const staffRows = sortStaffActivityRows(
      [...staffIds].map((userId) => {
        const existingRow = rowByUserId.get(userId);
        if (existingRow) return existingRow;

        return {
          userId,
          xp: 0,
          messageCount: 0,
          level: 1,
          streakCount: 0
        };
      })
    );

    const rankIndex = Math.max(
      0,
      staffRows.findIndex((entry) => entry.userId === targetUser.id)
    );
    const currentPlace = `#${rankIndex + 1} of ${staffRows.length}`;
    const totalPoints = buildStaffPoints(stats.messageCount);
    const activityLevel = resolveActivityLevel(totalPoints);
    const nextRankGoal = buildNextRankGoal(staffRows, rankIndex);

    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(
        EMBED_COPY.commands.staffActivity({
          targetUser: `<@${targetUser.id}>`,
          messageCount: Math.max(0, stats.messageCount),
          activityLevel,
          pointsEarned: totalPoints,
          messagesToday: Math.max(0, recentActivity.messagesToday),
          messagesThisWeek: Math.max(0, recentActivity.messagesThisWeek),
          totalServerMessages: Math.max(0, stats.messageCount),
          currentPlace,
          nextRankGoal
        })
      )
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.editReply({ embeds: [embed] });
  }
};
