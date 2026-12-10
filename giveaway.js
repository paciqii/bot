const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const {
  loadActiveGiveaways,
  upsertActiveGiveaway,
  deleteActiveGiveaway,
  upsertCompletedGiveaway,
  findCompletedGiveaway
} = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { SERVER_CONFIG } = require("../config/server");

const ENTRY_EMOJI_ID = "1488604054945927319";
const ENTRY_EMOJI_TEXT = "<:dns_bow_bnsify:1488604054945927319>";
const GIVEAWAY_ENTER_BUTTON_ID = "giveaway:enter";
const GIVEAWAY_ENTRIES_BUTTON_ID = "giveaway:entries";
const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;
const GIVEAWAY_ALLOWED_ROLE_IDS = SERVER_CONFIG.roles.giveawayAllowed;
const DEFAULT_COLOR = 0xffedfa;
const MIN_DURATION_MS = 10 * 1000;
const MAX_DURATION_MS = 20 * 24 * 60 * 60 * 1000;
const GIVEAWAY_SWEEP_INTERVAL_MS = 15000;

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
    if (!Number.isFinite(amount) || amount <= 0) {
      return null;
    }
    total += amount * units[unit];
  }

  const leftover = input.replace(tokenRegex, "").replace(/\s+/g, "");
  if (leftover.length > 0 || total <= 0) {
    return null;
  }

  return total;
}

function memberHasAnyRequiredRole(member, requiredRoleIds) {
  if (!Array.isArray(requiredRoleIds) || requiredRoleIds.length === 0) {
    return true;
  }

  return requiredRoleIds.some((roleId) => member?.roles?.cache?.has(roleId));
}

function memberCanManageGiveaway(member) {
  return require("../utils/adminRole").memberHasAdminRole(member) ||
    GIVEAWAY_ALLOWED_ROLE_IDS.some((roleId) => member?.roles?.cache?.has(roleId));
}

function parseColor(rawValue) {
  const input = String(rawValue || "").trim();
  if (!input) return DEFAULT_COLOR;

  const normalized = input.replace(/^#/, "").replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;

  const parsed = Number.parseInt(normalized, 16);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 0xffffff) return null;
  return parsed;
}

function buildGiveawayDescription({
  prize,
  hostUser,
  endUnix,
  winnerCount,
  bonusRoleEntries,
  requirements,
  requiredRoleMentions
}) {
  const extraEntriesText =
    Array.isArray(bonusRoleEntries) && bonusRoleEntries.length > 0
      ? bonusRoleEntries
          .map(
            (item) =>
              `${item.roleMention} gets **${item.entries}** ${item.entries === 1 ? "entry" : "entries"}`
          )
          .join("\n")
      : PLAIN_TEXT_COPY.commands.giveaway.defaults.none;
  const rawRequirementsText =
    String(requirements || PLAIN_TEXT_COPY.commands.giveaway.defaults.none).trim() ||
    PLAIN_TEXT_COPY.commands.giveaway.defaults.none;
  const requirementsText =
    rawRequirementsText.toLowerCase() === PLAIN_TEXT_COPY.commands.giveaway.defaults.none
      ? "click the giveaway button + follow rules"
      : rawRequirementsText;
  const requiredRolesText =
    Array.isArray(requiredRoleMentions) && requiredRoleMentions.length > 0
      ? requiredRoleMentions.join(", ")
      : PLAIN_TEXT_COPY.commands.giveaway.defaults.none;

  return EMBED_COPY.commands.giveaway.active({
    prize,
    hostUser,
    endUnix,
    winnerCount,
    requirementsText,
    requiredRolesText,
    entryEmoji: ENTRY_EMOJI_TEXT,
    extraEntriesText
  });
}

function buildEntryButtons(totalEntries) {
  const count = Number.isFinite(totalEntries) && totalEntries > 0 ? Math.floor(totalEntries) : 0;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(GIVEAWAY_ENTER_BUTTON_ID)
        .setLabel(PLAIN_TEXT_COPY.commands.giveaway.buttons.enter)
        .setEmoji({ id: ENTRY_EMOJI_ID, name: "dns_bow_bnsify" })
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(GIVEAWAY_ENTRIES_BUTTON_ID)
        .setLabel(PLAIN_TEXT_COPY.commands.giveaway.buttons.entries(count))
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(true)
    )
  ];
}

function buildEndedButtons(totalEntries) {
  const count = Number.isFinite(totalEntries) && totalEntries > 0 ? Math.floor(totalEntries) : 0;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(GIVEAWAY_ENTER_BUTTON_ID)
        .setLabel(PLAIN_TEXT_COPY.commands.giveaway.buttons.ended)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(true),
      new ButtonBuilder()
        .setCustomId(GIVEAWAY_ENTRIES_BUTTON_ID)
        .setLabel(PLAIN_TEXT_COPY.commands.giveaway.buttons.entries(count))
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(true)
    )
  ];
}

function getGiveawayStore(client) {
  if (!client.activeGiveaways) {
    client.activeGiveaways = new Map();
  }
  return client.activeGiveaways;
}

function getCompletedGiveawayStore(client) {
  if (!client.completedGiveaways) {
    client.completedGiveaways = new Map();
  }
  return client.completedGiveaways;
}

async function initializeGiveawayStore(client) {
  if (client.giveawayStoreInitialized) return;
  client.giveawayStoreInitialized = true;

  const store = getGiveawayStore(client);
  const restoredGiveaways = await loadActiveGiveaways();

  for (const restored of restoredGiveaways) {
    if (!restored?.messageId || !restored?.channelId) continue;
    store.set(restored.messageId, {
      channelId: restored.channelId,
      messageId: restored.messageId,
      winnerCount: restored.winnerCount,
      prize: restored.prize,
      hostId: restored.hostId,
      bonusRoleEntries: Array.isArray(restored.bonusRoleEntries) ? restored.bonusRoleEntries : [],
      requiredRoleIds: Array.isArray(restored.requiredRoleIds) ? restored.requiredRoleIds : [],
      endAtMs: restored.endAtMs,
      ending: false,
      timeoutHandle: null,
      entrants: restored.entrants instanceof Map ? restored.entrants : new Map()
    });
  }

  ensureGiveawaySweeper(client);
  for (const messageId of store.keys()) {
    scheduleGiveawayTimeout(client, messageId);
  }
}

function buildGiveawayEndedEmbed({ winnerText, prize, hostId, giveawayId }) {
  const prizeName =
    String(prize || PLAIN_TEXT_COPY.commands.giveaway.defaults.unknownPrize).trim() ||
    PLAIN_TEXT_COPY.commands.giveaway.defaults.unknownPrize;
  return new EmbedBuilder()
    .setColor(DEFAULT_COLOR)
    .setDescription(
      EMBED_COPY.commands.giveaway.ended({ winnerText, prizeName, hostId, giveawayId })
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function ensureGiveawaySweeper(client) {
  if (client.giveawaySweeperInterval) return;

  client.giveawaySweeperInterval = setInterval(() => {
    const now = Date.now();
    const store = getGiveawayStore(client);
    for (const [messageId, config] of store) {
      if (config?.endAtMs > now) continue;
      concludeGiveawayByMessageId(client, messageId).catch(() => null);
    }
  }, GIVEAWAY_SWEEP_INTERVAL_MS);
}

function scheduleGiveawayTimeout(client, messageId) {
  const store = getGiveawayStore(client);
  const config = store.get(messageId);
  if (!config) return;

  if (config.timeoutHandle) {
    clearTimeout(config.timeoutHandle);
  }

  const waitMs = Math.max(0, config.endAtMs - Date.now());
  config.timeoutHandle = setTimeout(() => {
    concludeGiveawayByMessageId(client, messageId).catch(() => null);
  }, waitMs);
}

async function concludeGiveawayByMessageId(client, messageId) {
  const store = getGiveawayStore(client);
  const config = store.get(messageId);
  if (!config || config.ending) return;

  config.ending = true;
  if (config.timeoutHandle) {
    clearTimeout(config.timeoutHandle);
  }

  try {
    await concludeGiveaway(client, config);
  } finally {
    store.delete(messageId);
    await deleteActiveGiveaway(messageId);
  }
}

function getMemberTickets(member, bonusRoleEntries) {
  if (!Array.isArray(bonusRoleEntries) || bonusRoleEntries.length === 0) {
    return 1;
  }

  let tickets = 1;
  for (const item of bonusRoleEntries) {
    if (!item?.roleId || !Number.isFinite(item.entries) || item.entries <= 0) continue;
    if (member?.roles?.cache?.has(item.roleId)) {
      tickets = Math.max(tickets, item.entries);
    }
  }

  return tickets;
}

function getTotalEntries(entrantsMap) {
  if (!(entrantsMap instanceof Map)) return 0;
  let total = 0;
  for (const tickets of entrantsMap.values()) {
    const parsed = Number(tickets) || 0;
    if (parsed > 0) total += parsed;
  }
  return total;
}

function pickWeightedWinners(pool, winnerCount) {
  const entries = [...pool.entries()]
    .map(([userId, tickets]) => ({ userId, tickets: Math.max(0, Number(tickets) || 0) }))
    .filter((item) => item.tickets > 0);

  const winners = [];

  while (winners.length < winnerCount && entries.length > 0) {
    const totalTickets = entries.reduce((sum, item) => sum + item.tickets, 0);
    let pick = Math.random() * totalTickets;
    let pickedIndex = 0;

    for (let i = 0; i < entries.length; i += 1) {
      pick -= entries[i].tickets;
      if (pick <= 0) {
        pickedIndex = i;
        break;
      }
    }

    winners.push(entries[pickedIndex].userId);
    entries.splice(pickedIndex, 1);
  }

  return winners;
}

async function concludeGiveaway(client, config) {
  const channel = await client.channels.fetch(config.channelId).catch(() => null);
  if (!channel?.isTextBased()) return;

  const totalEntries = getTotalEntries(config.entrants);
  const giveawayMessage = await channel.messages.fetch(config.messageId).catch(() => null);
  if (giveawayMessage) {
    await giveawayMessage.edit({ components: buildEndedButtons(totalEntries) }).catch(() => null);
  }

  if (!(config.entrants instanceof Map) || config.entrants.size === 0) {
    await channel.send(PLAIN_TEXT_COPY.commands.giveaway.noValidEntries(config.prize)).catch(() => null);
    return;
  }

  const ticketPool = config.entrants;

  const winners = pickWeightedWinners(ticketPool, config.winnerCount);
  if (winners.length === 0) {
    await channel.send(PLAIN_TEXT_COPY.commands.giveaway.noValidEntries(config.prize)).catch(() => null);
    return;
  }

  const winnerMentions = winners.map((id) => `<@${id}>`).join(", ");
  const endMessage = await channel
    .send({
      embeds: [
        buildGiveawayEndedEmbed({
          winnerText: winnerMentions,
          prize: config.prize,
          hostId: config.hostId,
          giveawayId: config.messageId
        })
      ]
    })
    .catch(() => null);

  const completedStore = getCompletedGiveawayStore(client);
  const completedConfig = {
    giveawayMessageId: config.messageId,
    channelId: config.channelId,
    prize: config.prize,
    hostId: config.hostId,
    ticketPool: new Map(ticketPool),
    winnerHistory: new Set(winners),
    lookupIds: [config.messageId, endMessage?.id].filter(Boolean)
  };
  completedStore.set(config.messageId, completedConfig);
  if (endMessage?.id) {
    completedStore.set(endMessage.id, completedConfig);
  }
  await upsertCompletedGiveaway(completedConfig);
}

async function handleEnterButton(interaction, client) {
  await initializeGiveawayStore(client);

  const messageId = interaction.message?.id;
  if (!messageId) {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.giveaway.invalidEntryButton,
      flags: MessageFlags.Ephemeral
    });
    return;
  }

  const store = getGiveawayStore(client);
  const giveaway = store.get(messageId);
  if (!giveaway) {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.giveaway.noLongerActive,
      flags: MessageFlags.Ephemeral
    });
    return;
  }

  if (Date.now() >= giveaway.endAtMs) {
    await concludeGiveawayByMessageId(client, messageId).catch(() => null);
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.giveaway.alreadyEnded,
      flags: MessageFlags.Ephemeral
    });
    return;
  }

  const member =
    interaction.member?.roles?.cache
      ? interaction.member
      : await interaction.guild?.members.fetch(interaction.user.id).catch(() => null);

  const requiredRoleIds = Array.isArray(giveaway.requiredRoleIds) ? giveaway.requiredRoleIds : [];
  if (!memberHasAnyRequiredRole(member, requiredRoleIds)) {
    const requiredMentions = requiredRoleIds.map((roleId) => `<@&${roleId}>`).join(", ");
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.giveaway.requiredRoles(requiredMentions),
      flags: MessageFlags.Ephemeral,
      allowedMentions: { roles: requiredRoleIds, users: [], repliedUser: false }
    });
    return;
  }

  const tickets = getMemberTickets(member, giveaway.bonusRoleEntries);

  if (!(giveaway.entrants instanceof Map)) {
    giveaway.entrants = new Map();
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  if (giveaway.entrants.has(interaction.user.id)) {
    const existing = giveaway.entrants.get(interaction.user.id) || tickets;
    await interaction.editReply({
      content: PLAIN_TEXT_COPY.commands.giveaway.alreadyEntered(existing)
    });
    return;
  }

  giveaway.entrants.set(interaction.user.id, tickets);
  await upsertActiveGiveaway(giveaway);
  const totalEntries = getTotalEntries(giveaway.entrants);

  await interaction.message.edit({ components: buildEntryButtons(totalEntries) }).catch(() => null);

  await interaction.editReply({
    content: PLAIN_TEXT_COPY.commands.giveaway.entered(tickets)
  });
}

function pickLatestActiveGiveawayInChannel(store, channelId) {
  const channelKey = String(channelId || "").trim();
  if (!channelKey) return null;

  let picked = null;
  let pickedId = 0n;
  for (const giveaway of store.values()) {
    if (!giveaway || String(giveaway.channelId || "") !== channelKey) continue;
    const rawId = String(giveaway.messageId || "").trim();
    let parsedId = 0n;
    try {
      parsedId = BigInt(rawId);
    } catch {
      parsedId = 0n;
    }

    if (!picked || parsedId > pickedId) {
      picked = giveaway;
      pickedId = parsedId;
    }
  }

  return picked;
}

async function removeEntrantFromGiveaway(client, { userId, channelId = null, giveawayMessageId = null } = {}) {
  await initializeGiveawayStore(client);

  const targetUserId = String(userId || "").trim();
  if (!targetUserId) {
    return { ok: false, reason: "invalid_user" };
  }

  const store = getGiveawayStore(client);
  const explicitGiveawayId = String(giveawayMessageId || "").trim();
  const giveaway = explicitGiveawayId
    ? store.get(explicitGiveawayId) || null
    : pickLatestActiveGiveawayInChannel(store, channelId);

  if (!giveaway) {
    return { ok: false, reason: "not_found" };
  }

  if (Date.now() >= giveaway.endAtMs) {
    await concludeGiveawayByMessageId(client, giveaway.messageId).catch(() => null);
    return { ok: false, reason: "ended", giveawayMessageId: giveaway.messageId };
  }

  if (!(giveaway.entrants instanceof Map)) {
    giveaway.entrants = new Map();
  }

  if (!giveaway.entrants.has(targetUserId)) {
    return { ok: false, reason: "not_entered", giveawayMessageId: giveaway.messageId };
  }

  const removedTickets = Number(giveaway.entrants.get(targetUserId)) || 1;
  giveaway.entrants.delete(targetUserId);
  await upsertActiveGiveaway(giveaway);

  const totalEntries = getTotalEntries(giveaway.entrants);
  const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);
  const giveawayMessage = channel?.isTextBased?.()
    ? await channel.messages.fetch(giveaway.messageId).catch(() => null)
    : null;

  if (giveawayMessage) {
    await giveawayMessage.edit({ components: buildEntryButtons(totalEntries) }).catch(() => null);
  }

  return {
    ok: true,
    giveawayMessageId: giveaway.messageId,
    channelId: giveaway.channelId,
    prize: giveaway.prize,
    removedTickets,
    totalEntries
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.giveaway.name)
    .setDescription(COMMAND_META.giveaway.description)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.giveaway.subcommands.start.name)
        .setDescription(COMMAND_META.giveaway.subcommands.start.description)
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.duration.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.duration.description)
            .setRequired(true)
        )
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.winners.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.winners.description)
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(20)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.prize.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.prize.description)
            .setRequired(true)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.requirements.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.requirements.description)
            .setRequired(false)
            .setMaxLength(500)
        )
        .addUserOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.host.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.host.description)
            .setRequired(false)
        )
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.color.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.color.description)
            .setRequired(false)
        )
        .addAttachmentOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.thumbnail.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.thumbnail.description)
            .setRequired(false)
        )
        .addAttachmentOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.image.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.image.description)
            .setRequired(false)
        )
        .addRoleOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.extraRole.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.extraRole.description)
            .setRequired(false)
        )
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.extraEntries.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.extraEntries.description)
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(50)
        )
        .addRoleOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.extraRole2.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.extraRole2.description)
            .setRequired(false)
        )
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.extraEntries2.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.extraEntries2.description)
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(50)
        )
        .addRoleOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.extraRole3.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.extraRole3.description)
            .setRequired(false)
        )
        .addRoleOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.requiredRole.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.requiredRole.description)
            .setRequired(false)
        )
        .addRoleOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.requiredRole2.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.requiredRole2.description)
            .setRequired(false)
        )
        .addRoleOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.requiredRole3.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.requiredRole3.description)
            .setRequired(false)
        )
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.start.options.extraEntries3.name)
            .setDescription(COMMAND_META.giveaway.subcommands.start.options.extraEntries3.description)
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(50)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.giveaway.subcommands.reroll.name)
        .setDescription(COMMAND_META.giveaway.subcommands.reroll.description)
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.giveaway.subcommands.reroll.options.giveawayId.name)
            .setDescription(COMMAND_META.giveaway.subcommands.reroll.options.giveawayId.description)
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    await initializeGiveawayStore(interaction.client);

    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.giveaway.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const member =
      interaction.member?.roles?.cache
        ? interaction.member
        : await interaction.guild?.members.fetch(interaction.user.id).catch(() => null);

    if (!memberCanManageGiveaway(member)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.giveaway.noPermission,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();

    if (subcommand === "reroll") {
      const giveawayId = interaction.options.getString("giveaway_id", true).trim();
      const completedStore = getCompletedGiveawayStore(interaction.client);
      let completed = completedStore.get(giveawayId);
      if (!completed) {
        completed = await findCompletedGiveaway(giveawayId);
        if (completed) {
          completedStore.set(completed.giveawayMessageId, completed);
          for (const lookupId of completed.lookupIds || []) {
            completedStore.set(lookupId, completed);
          }
        }
      }

      if (!completed) {
        await interaction.reply({
          content: PLAIN_TEXT_COPY.commands.giveaway.rerollNotFound,
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const eligiblePool = new Map();
      for (const [userId, tickets] of completed.ticketPool.entries()) {
        if (!completed.winnerHistory?.has(userId)) {
          eligiblePool.set(userId, tickets);
        }
      }

      if (eligiblePool.size === 0) {
        await interaction.reply({
          content: PLAIN_TEXT_COPY.commands.giveaway.noEligibleEntrants,
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const rerolledWinner = pickWeightedWinners(eligiblePool, 1)[0];
      if (!rerolledWinner) {
        await interaction.reply({
          content: PLAIN_TEXT_COPY.commands.giveaway.rerollFailed,
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (!completed.winnerHistory) {
        completed.winnerHistory = new Set();
      }
      completed.winnerHistory.add(rerolledWinner);
      await upsertCompletedGiveaway(completed);

      await interaction.reply({
        embeds: [
          buildGiveawayEndedEmbed({
            winnerText: `<@${rerolledWinner}>`,
            prize: completed.prize,
            hostId: completed.hostId,
            giveawayId: completed.giveawayMessageId
          })
        ]
      });
      return;
    }

    const durationInput = interaction.options.getString("duration", true);
    const winnerCount = interaction.options.getInteger("winners", true);
    const prize = interaction.options.getString("prize", true).trim();
    const requirements = interaction.options.getString("requirements")?.trim() || "none";
    const hostUser = interaction.options.getUser("host") || interaction.user;
    const colorInput = interaction.options.getString("color");
    const thumbnail = interaction.options.getAttachment("thumbnail");
    const image = interaction.options.getAttachment("image");
    const extraRole = interaction.options.getRole("extra_role");
    const extraEntries = interaction.options.getInteger("extra_entries") || 0;
    const extraRole2 = interaction.options.getRole("extra_role_2");
    const extraEntries2 = interaction.options.getInteger("extra_entries_2") || 0;
    const extraRole3 = interaction.options.getRole("extra_role_3");
    const extraEntries3 = interaction.options.getInteger("extra_entries_3") || 0;
    const requiredRole = interaction.options.getRole("required_role");
    const requiredRole2 = interaction.options.getRole("required_role_2");
    const requiredRole3 = interaction.options.getRole("required_role_3");

    const bonusRolePairs = [
      { role: extraRole, entries: extraEntries },
      { role: extraRole2, entries: extraEntries2 },
      { role: extraRole3, entries: extraEntries3 }
    ];
    const requiredRoles = [requiredRole, requiredRole2, requiredRole3].filter(Boolean);

    const durationMs = parseDurationMs(durationInput);
    if (!durationMs || durationMs < MIN_DURATION_MS || durationMs > MAX_DURATION_MS) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.giveaway.invalidDuration,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!prize) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.giveaway.emptyPrize,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (bonusRolePairs.some((pair) => (pair.role && !pair.entries) || (!pair.role && pair.entries > 0))) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.giveaway.bonusRoleMismatch,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const configuredBonusRoles = bonusRolePairs.filter((pair) => pair.role && pair.entries > 0);
    const uniqueRoleIds = new Set(configuredBonusRoles.map((pair) => pair.role.id));
    if (uniqueRoleIds.size !== configuredBonusRoles.length) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.giveaway.duplicateBonusRole,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const bonusRoleEntries = configuredBonusRoles.map((pair) => ({
      roleId: pair.role.id,
      roleMention: pair.role.toString(),
      entries: pair.entries
    }));

    const requiredRoleIds = Array.from(new Set(requiredRoles.map((role) => role.id)));
    const requiredRoleMentions = requiredRoleIds.map((roleId) => `<@&${roleId}>`);

    const color = parseColor(colorInput);
    if (color === null) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.giveaway.invalidColor,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (thumbnail && thumbnail.contentType && !thumbnail.contentType.startsWith("image/")) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.giveaway.invalidThumbnail,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (image && image.contentType && !image.contentType.startsWith("image/")) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.giveaway.invalidImage,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const endMs = Date.now() + durationMs;
    const endUnix = Math.floor(endMs / 1000);
    const embed = new EmbedBuilder()
      .setColor(color)
      .setDescription(
        buildGiveawayDescription({
          prize,
          hostUser,
          endUnix,
          winnerCount,
          bonusRoleEntries,
          requirements,
          requiredRoleMentions
        })
      )
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    if (thumbnail?.url) embed.setThumbnail(thumbnail.url);
    if (image?.url) embed.setImage(image.url);

    const giveawayMessage = await interaction.channel.send({
      embeds: [embed],
      components: buildEntryButtons(0)
    });

    const rerollCommand = `/giveaway reroll giveaway_id:${giveawayMessage.id}`;
    const dmSent = await interaction.user
      .send(
        PLAIN_TEXT_COPY.commands.giveaway.createdDm({
          prize,
          giveawayId: giveawayMessage.id,
          rerollCommand
        })
      )
      .then(() => true)
      .catch(() => false);

    const store = getGiveawayStore(interaction.client);
    const activeConfig = {
      channelId: giveawayMessage.channelId,
      messageId: giveawayMessage.id,
      winnerCount,
      prize,
      hostId: hostUser.id,
      bonusRoleEntries,
      requiredRoleIds,
      endAtMs: endMs,
      ending: false,
      timeoutHandle: null,
      entrants: new Map()
    };
    store.set(giveawayMessage.id, activeConfig);
    await upsertActiveGiveaway(activeConfig);
    ensureGiveawaySweeper(interaction.client);
    scheduleGiveawayTimeout(interaction.client, giveawayMessage.id);

    await interaction.editReply({
      content: PLAIN_TEXT_COPY.commands.giveaway.posted(endUnix, dmSent),
    });
  }
  ,
  initializeGiveawayStore,
  GIVEAWAY_ALLOWED_ROLE_IDS,
  GIVEAWAY_ENTER_BUTTON_ID,
  handleEnterButton,
  removeEntrantFromGiveaway
};

