const { SlashCommandBuilder, EmbedBuilder, ChannelType } = require("discord.js");
const { getTicketQueueSnapshotByOwner, getTicketQueuePosition, upsertTicketQueueEntry } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");
const { SERVER_CONFIG } = require("../config/server");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const ORDER_PANEL_CHANNEL_IDS = [
  SERVER_CONFIG.channels.orderCommand,
  SERVER_CONFIG.channels.legacyOrderPanel
].filter(Boolean);
const ORDER_UPDATE_BUTTON_PREFIX = "order:update:";

function normalizeQueueNumberForDisplay(value, withHash = false) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return withHash ? "#pending" : "pending";
  }
  return withHash ? `#${parsed}` : String(parsed);
}

function mapServiceLabel(selectedForm) {
  const value = String(selectedForm || "").trim();
  if (value === "ugc_services") return "ugc services";
  if (value === "discord_services") return "purchases";
  if (value === "discord_services") return "discord services";
  if (value === "goodies_support") return "goodies & support";
  return value || "Not provided";
}

function mapStatusLabel(orderStatus) {
  const status = String(orderStatus || "").trim().toLowerCase();
  if (status === "in_progress") return "In Progress";
  if (status === "completed") return "Completed";
  return "Waiting";
}

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.checkWaitlist.error(message));
}

function parseOrderButtonPayload(customId, prefix) {
  if (!String(customId || "").startsWith(prefix)) return null;
  const payload = String(customId).slice(prefix.length);
  const [action = "", targetUserId = "", ticketChannelId = ""] = payload.split(":");
  return {
    action: String(action || "").trim().toLowerCase(),
    targetUserId: String(targetUserId || "").trim(),
    ticketChannelId: String(ticketChannelId || "").trim()
  };
}

function getOrderPayloadFromPanelMessage(message) {
  const rows = Array.isArray(message?.components) ? message.components : [];
  for (const row of rows) {
    for (const component of row.components || []) {
      const customId = String(component?.customId || "");
      if (customId.startsWith(ORDER_UPDATE_BUTTON_PREFIX)) {
        const payload = parseOrderButtonPayload(customId, ORDER_UPDATE_BUTTON_PREFIX);
        if (payload?.targetUserId && payload?.ticketChannelId) {
          return payload;
        }
      }

      for (const option of component.options || []) {
        const optionValue = String(option?.value || "");
        if (!optionValue.startsWith(ORDER_UPDATE_BUTTON_PREFIX)) continue;
        const payload = parseOrderButtonPayload(optionValue, ORDER_UPDATE_BUTTON_PREFIX);
        if (payload?.targetUserId && payload?.ticketChannelId) {
          return payload;
        }
      }
    }
  }
  return null;
}

function extractOrderStatusLabelFromPanelMessage(message) {
  const description = String(message?.embeds?.[0]?.description || "");
  const match =
    description.match(/status:\s*([^\n]+)/i) ||
    description.match(/♡‿・\s*status[^\n]*\n[^\n]*♡\s*(.*?)\s*~\s*\.ᐟ/i);
  return String(match?.[1] || "").trim().toLowerCase();
}

function extractOrderItemsFromPanelMessage(message) {
  const description = String(message?.embeds?.[0]?.description || "");
  const currentCardMatch = description.match(
    /♡‿・\s*items ordered[^\n]*\n[^\n]*♡\s*(.*?)\s*~\s*\.ᐟ/i
  );
  if (currentCardMatch?.[1]) return String(currentCardMatch[1]).trim() || null;

  const lines = description.split("\n");

  for (const line of lines) {
    const normalizedLine = String(line || "");
    const lowerLine = normalizedLine.toLowerCase();
    const labelIndex = lowerLine.indexOf("items ::");
    if (labelIndex === -1) continue;

    const value = normalizedLine
      .slice(labelIndex + "items ::".length)
      .trim()
      .replace(/^꒰\s*/u, "")
      .trim();
    return value || null;
  }

  return null;
}

async function fetchRecentMessages(channel, maxMessages = 200) {
  if (!channel?.messages?.fetch) return [];

  const results = [];
  let before;

  while (results.length < maxMessages) {
    const remaining = maxMessages - results.length;
    const batch = await channel.messages.fetch({ limit: Math.min(100, remaining), before }).catch(() => null);
    if (!batch?.size) break;

    results.push(...batch.values());
    if (batch.size < 100) break;
    before = batch.lastKey();
  }

  return results;
}

async function findLatestOrderPanelStateForUser(guild, userId) {
  const guildKey = String(guild?.id || "").trim();
  const userKey = String(userId || "").trim();
  if (!guildKey || !userKey) return null;

  const orderPanelChannels = (
    await Promise.all(
      ORDER_PANEL_CHANNEL_IDS.map(async (channelId) =>
        guild.channels.cache.get(channelId) ||
        (await guild.channels.fetch(channelId).catch(() => null))
      )
    )
  ).filter((channel) => channel?.isTextBased?.());
  if (!orderPanelChannels.length) return null;

  const recentMessages = (
    await Promise.all(orderPanelChannels.map((channel) => fetchRecentMessages(channel, 220)))
  ).flat();
  if (!recentMessages.length) return null;

  let latestMatch = null;
  for (const message of recentMessages) {
    const payload = getOrderPayloadFromPanelMessage(message);
    if (!payload?.targetUserId || !payload?.ticketChannelId) continue;
    if (payload.targetUserId !== userKey) continue;

    const candidate = {
      ticketChannelId: payload.ticketChannelId,
      statusLabel: extractOrderStatusLabelFromPanelMessage(message),
      orderItems: extractOrderItemsFromPanelMessage(message),
      createdTimestamp: Number(message?.createdTimestamp || 0)
    };

    if (!latestMatch || candidate.createdTimestamp > latestMatch.createdTimestamp) {
      latestMatch = candidate;
    }
  }

  if (!latestMatch) return null;

  return {
    ticketChannelId: latestMatch.ticketChannelId,
    statusLabel: latestMatch.statusLabel,
    orderItems: latestMatch.orderItems
  };
}

function buildWaitlistStatusEmbed(userId, snapshot) {
  const userMention = `<@${userId}>`;
  const positionText = normalizeQueueNumberForDisplay(snapshot?.queueNumber, true);
  const serviceText = mapServiceLabel(snapshot?.orderItems);
  const statusText = mapStatusLabel(snapshot?.orderStatus);

  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.checkWaitlist.status({ userMention, positionText, serviceText, statusText }))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function findActiveOwnedTicketChannel(guild, userId) {
  if (!guild?.channels?.cache || !userId) return null;

  return (
    guild.channels.cache.find(
      (channel) =>
        channel?.type === ChannelType.GuildText &&
        !String(channel?.name || "").startsWith("closed-") &&
        String(channel?.topic || "").includes(`owner:${userId}`)
    ) || null
  );
}

function buildWaitlistOverviewEmbed(totalInQueue) {
  const queueSize = Number.isSafeInteger(totalInQueue) && totalInQueue >= 0 ? totalInQueue : 0;
  const queueLabel = queueSize === 1 ? "person" : "people";

  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.checkWaitlist.overview(queueSize, queueLabel))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.checkWaitlist.name)
    .setDescription(COMMAND_META.checkWaitlist.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")]
      });
      return;
    }

    await interaction.deferReply();

    const snapshot = await getTicketQueueSnapshotByOwner(interaction.guildId, interaction.user.id).catch(() => null);
    if (!snapshot?.ok) {
      await interaction.editReply({
        embeds: [buildErrorEmbed("Could not load the waitlist right now. Please try again shortly.")]
      });
      return;
    }

    if (!snapshot.channelId) {
      const fallbackTicketChannel = findActiveOwnedTicketChannel(interaction.guild, interaction.user.id);
      if (fallbackTicketChannel) {
        const queueByChannel = await getTicketQueuePosition(interaction.guildId, fallbackTicketChannel.id).catch(() => null);
        const hasQueuePosition =
          Number.isSafeInteger(queueByChannel?.queueNumber) && queueByChannel.queueNumber > 0;

        if (queueByChannel?.ok && hasQueuePosition) {
          await interaction.editReply({
            embeds: [
              buildWaitlistStatusEmbed(interaction.user.id, {
                queueNumber: queueByChannel.queueNumber,
                ordersAhead: queueByChannel.ordersAhead,
                orderItems: queueByChannel.orderItems,
                orderStatus: "in_progress"
              })
            ]
          });
          return;
        }
      }

      const orderPanelState = await findLatestOrderPanelStateForUser(interaction.guild, interaction.user.id);
      if (orderPanelState?.ticketChannelId) {
        const orderItemsFromPanel = String(orderPanelState?.orderItems || "").trim() || null;
        let queueByPanelChannel = await getTicketQueuePosition(interaction.guildId, orderPanelState.ticketChannelId).catch(() => null);
        let hasPanelQueuePosition =
          Number.isSafeInteger(queueByPanelChannel?.queueNumber) && queueByPanelChannel.queueNumber > 0;

        const startedInPanel = orderPanelState.statusLabel === "started";
        if ((!queueByPanelChannel?.ok || !hasPanelQueuePosition) && startedInPanel) {
          await upsertTicketQueueEntry({
            guildId: interaction.guildId,
            channelId: orderPanelState.ticketChannelId,
            ownerId: interaction.user.id,
            orderItems: orderItemsFromPanel,
            selectedForm: null,
            orderStatus: "in_progress",
            isStartedQueueEntry: true
          }).catch(() => ({ ok: false, inserted: false }));

          queueByPanelChannel = await getTicketQueuePosition(interaction.guildId, orderPanelState.ticketChannelId).catch(() => null);
          hasPanelQueuePosition =
            Number.isSafeInteger(queueByPanelChannel?.queueNumber) && queueByPanelChannel.queueNumber > 0;
        }

        if (queueByPanelChannel?.ok && hasPanelQueuePosition) {
          await interaction.editReply({
            embeds: [
              buildWaitlistStatusEmbed(interaction.user.id, {
                queueNumber: queueByPanelChannel.queueNumber,
                ordersAhead: queueByPanelChannel.ordersAhead,
                orderItems: queueByPanelChannel.orderItems || orderItemsFromPanel,
                orderStatus: startedInPanel ? "in_progress" : "waiting"
              })
            ]
          });
          return;
        }
      }

      await interaction.editReply({ embeds: [buildWaitlistOverviewEmbed(snapshot.totalInQueue)] });
      return;
    }

    await interaction.editReply({ embeds: [buildWaitlistStatusEmbed(interaction.user.id, snapshot)] });
  }
};

