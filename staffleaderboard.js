const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const {
  getMessageCountLeaderboard,
  getRecentMessageActivityLeaderboard
} = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const {
  memberHasTrackedStaffRole,
  sortStaffActivityRows,
  buildStaffPoints
} = require("../utils/staffActivity");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const STAFF_LEADERBOARD_BUTTON_PREFIX = "staffleaderboard:page:";
const PAGE_SIZE = 5;
const STAFF_LEADERBOARD_BUTTON_EMOJI = { id: "1505072901357961237" };

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(message);
}

function buildLeaderboardLines(rows, emptyLine) {
  if (!rows.length) {
    return [emptyLine];
  }

  return rows.map((entry) => {
    const points = buildStaffPoints(entry.messageCount);
    return `<a:dns_nwerdi:1476620441908154429><:nwerdi_dns:1476592669697507338><:dnsAPcrayons:1505072901357961237>﹒<@${entry.userId}>
<:nwerdi_dns:1476592669697507338><:nwerdi_dns:1476592669697507338>⌒⌒﹒ ${points.toLocaleString()} points`;
  });
}

function clampPage(page, totalPages) {
  const safePage = Number.parseInt(page, 10) || 1;
  const safeTotalPages = Math.max(1, Number.parseInt(totalPages, 10) || 1);
  return Math.min(Math.max(1, safePage), safeTotalPages);
}

function getPageCount(weeklyRows, overallRows) {
  return Math.max(
    1,
    Math.ceil(Math.max(weeklyRows.length, overallRows.length, 1) / PAGE_SIZE)
  );
}

function getPageSlice(rows, page) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  return rows.slice(startIndex, startIndex + PAGE_SIZE);
}

function buildLeaderboardButtons(page, totalPages) {
  if (totalPages <= 1) return [];

  const safePage = clampPage(page, totalPages);

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${STAFF_LEADERBOARD_BUTTON_PREFIX}${safePage - 1}`)
        .setLabel("prev")
        .setEmoji(STAFF_LEADERBOARD_BUTTON_EMOJI)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(safePage <= 1),
      new ButtonBuilder()
        .setCustomId(`${STAFF_LEADERBOARD_BUTTON_PREFIX}${safePage}`)
        .setLabel(`page ${safePage}/${totalPages}`)
        .setEmoji(STAFF_LEADERBOARD_BUTTON_EMOJI)
        .setStyle(ButtonStyle.Primary)
        .setDisabled(true),
      new ButtonBuilder()
        .setCustomId(`${STAFF_LEADERBOARD_BUTTON_PREFIX}${safePage + 1}`)
        .setLabel("next")
        .setEmoji(STAFF_LEADERBOARD_BUTTON_EMOJI)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(safePage >= totalPages)
    )
  ];
}

async function loadStaffLeaderboardRows(guild) {
  const fetchedMembers = (await guild.members.fetch().catch(() => null)) || guild.members.cache;
  const staffIds = new Set();

  for (const member of fetchedMembers.values()) {
    if (memberHasTrackedStaffRole(member)) {
      staffIds.add(member.id);
    }
  }

  if (!staffIds.size) {
    return { ok: false, reason: "no_staff" };
  }

  const [overallRows, weeklyRows] = await Promise.all([
    getMessageCountLeaderboard(guild.id, 0),
    getRecentMessageActivityLeaderboard(guild.id, { dayCount: 7, limit: 0 })
  ]).catch(() => [null, null]);

  if (!overallRows || !weeklyRows) {
    return { ok: false, reason: "load_failed" };
  }

  const overallRowByUserId = new Map(overallRows.map((row) => [String(row.userId || ""), row]));
  const weeklyRowByUserId = new Map(weeklyRows.map((row) => [String(row.userId || ""), row]));

  const overallStaffRows = sortStaffActivityRows(
    [...staffIds].map((userId) => {
      const existingRow = overallRowByUserId.get(userId);
      if (existingRow) return existingRow;

      return {
        userId,
        xp: 0,
        messageCount: 0
      };
    })
  ).filter((entry) => entry.messageCount > 0);

  const weeklyStaffRows = sortStaffActivityRows(
    [...staffIds].map((userId) => {
      const existingRow = weeklyRowByUserId.get(userId);
      if (existingRow) {
        return {
          userId,
          xp: 0,
          messageCount: existingRow.messageCount
        };
      }

      return {
        userId,
        xp: 0,
        messageCount: 0
      };
    })
  ).filter((entry) => entry.messageCount > 0);

  return {
    ok: true,
    weeklyStaffRows,
    overallStaffRows
  };
}

function buildLeaderboardEmbed(page, weeklyRows, overallRows) {
  const totalPages = getPageCount(weeklyRows, overallRows);
  const safePage = clampPage(page, totalPages);
  const weeklyPageRows = getPageSlice(weeklyRows, safePage);
  const overallPageRows = getPageSlice(overallRows, safePage);

  const weeklyLines = buildLeaderboardLines(
    weeklyPageRows,
    weeklyRows.length > 0
      ? "⌒⌒﹒no more weekly entries on this page"
      : PLAIN_TEXT_COPY.commands.staffLeaderboard.noWeeklyActivity
  );
  const overallLines = buildLeaderboardLines(
    overallPageRows,
    overallRows.length > 0
      ? "⌒⌒﹒no more overall entries on this page"
      : PLAIN_TEXT_COPY.commands.staffLeaderboard.noOverallActivity
  );

  const embed = new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      EMBED_COPY.commands.staffLeaderboard({
        weeklyLines,
        overallLines
      })
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });

  return {
    embed,
    components: buildLeaderboardButtons(safePage, totalPages)
  };
}

module.exports = {
  async handleStaffLeaderboardButton(interaction) {
    if (!interaction.customId?.startsWith(STAFF_LEADERBOARD_BUTTON_PREFIX)) {
      return false;
    }

    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.staffLeaderboard.inGuildOnly)],
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (!memberHasTrackedStaffRole(interaction.member)) {
      await interaction.reply({
        content: "Only tracked staff can use these leaderboard buttons.",
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const requestedPage = interaction.customId.slice(STAFF_LEADERBOARD_BUTTON_PREFIX.length);
    const loaded = await loadStaffLeaderboardRows(interaction.guild);

    if (!loaded.ok) {
      const message =
        loaded.reason === "no_staff"
          ? PLAIN_TEXT_COPY.commands.staffLeaderboard.noTrackedStaff
          : PLAIN_TEXT_COPY.commands.staffLeaderboard.loadFailed;
      await interaction.reply({
        embeds: [buildErrorEmbed(message)],
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const view = buildLeaderboardEmbed(requestedPage, loaded.weeklyStaffRows, loaded.overallStaffRows);
    await interaction.update({
      embeds: [view.embed],
      components: view.components
    });
    return true;
  },
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.staffLeaderboard.name)
    .setDescription(COMMAND_META.staffLeaderboard.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.staffLeaderboard.inGuildOnly)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply();

    const loaded = await loadStaffLeaderboardRows(interaction.guild);
    if (!loaded.ok) {
      const message =
        loaded.reason === "no_staff"
          ? PLAIN_TEXT_COPY.commands.staffLeaderboard.noTrackedStaff
          : PLAIN_TEXT_COPY.commands.staffLeaderboard.loadFailed;
      await interaction.editReply({
        embeds: [buildErrorEmbed(message)]
      });
      return;
    }

    const view = buildLeaderboardEmbed(1, loaded.weeklyStaffRows, loaded.overallStaffRows);
    await interaction.editReply({
      embeds: [view.embed],
      components: view.components
    });
  }
};
