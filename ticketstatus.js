const {
  SlashCommandBuilder,
  ChannelType,
  EmbedBuilder,
  MessageFlags
} = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const {
  STATUS_OPTIONS,
  canManageAllTicketStatuses,
  canUseTicketStatusCommand,
  getConfiguredTicketStatusCreators,
  getConfiguredTicketStatusTypes,
  getEffectiveTicketStatusPanelState,
  getTicketTypeStatusLabel,
  getTicketStatusCreatorByKey,
  getTicketStatusCreatorByUserId,
  refreshTicketStatusPanel,
  saveTicketStatusPanelState
} = require("../utils/ticketStatusPanel");

const ERROR_COLOR = 0xffedfa;
const THEME_COLOR = 0xffedfa;
const DEFAULT_CHANNEL_ID = String(PLAIN_TEXT_COPY.commands.ticketStatus.defaultChannelId || "").trim();
const OPEN_STATE_VALUE = "open";
const CLOSED_STATE_VALUE = "closed";
const CREATOR_CHOICES = getConfiguredTicketStatusCreators();
const TICKET_TYPE_CHOICES = getConfiguredTicketStatusTypes();
const ALL_TICKET_TYPES_VALUE = "all";

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.ticketStatus.error(message));
}

function buildSuccessEmbed(message) {
  return new EmbedBuilder().setColor(THEME_COLOR).setDescription(message);
}

async function resolvePanelChannel(interaction, explicitChannel = null) {
  if (explicitChannel?.isTextBased?.()) return explicitChannel;

  const fallbackChannelId = DEFAULT_CHANNEL_ID;
  if (!fallbackChannelId) return null;

  return (
    interaction.guild.channels.cache.get(fallbackChannelId) ||
    (await interaction.guild.channels.fetch(fallbackChannelId).catch(() => null))
  );
}

module.exports = {
  data: (() => {
    const builder = new SlashCommandBuilder()
      .setName(COMMAND_META.ticketStatus.name)
      .setDescription(COMMAND_META.ticketStatus.description)
      .setDMPermission(false)
      .addSubcommand((subcommand) =>
        subcommand
          .setName(COMMAND_META.ticketStatus.subcommands.panel.name)
          .setDescription(COMMAND_META.ticketStatus.subcommands.panel.description)
          .addChannelOption((option) =>
            option
              .setName(COMMAND_META.ticketStatus.subcommands.panel.options.channel.name)
              .setDescription(COMMAND_META.ticketStatus.subcommands.panel.options.channel.description)
              .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
              .setRequired(false)
          )
      )
      .addSubcommand((subcommand) => {
        const nextSubcommand = subcommand
          .setName(COMMAND_META.ticketStatus.subcommands.set.name)
          .setDescription(COMMAND_META.ticketStatus.subcommands.set.description)
          .addStringOption((option) => {
            let nextOption = option
              .setName(COMMAND_META.ticketStatus.subcommands.set.options.status.name)
              .setDescription(COMMAND_META.ticketStatus.subcommands.set.options.status.description)
              .setRequired(true);

            for (const status of STATUS_OPTIONS) {
              nextOption = nextOption.addChoices({ name: status, value: status });
            }

            return nextOption;
          })
          .addStringOption((option) => {
            let nextOption = option
              .setName(COMMAND_META.ticketStatus.subcommands.set.options.creator.name)
              .setDescription(COMMAND_META.ticketStatus.subcommands.set.options.creator.description)
              .setRequired(false);

            for (const creator of CREATOR_CHOICES) {
              nextOption = nextOption.addChoices({ name: creator.label, value: creator.key });
            }

            return nextOption;
          });

        return nextSubcommand;
      })
      .addSubcommand((subcommand) =>
        subcommand
          .setName(COMMAND_META.ticketStatus.subcommands.tickets.name)
          .setDescription(COMMAND_META.ticketStatus.subcommands.tickets.description)
          .addStringOption((option) =>
            option
              .setName(COMMAND_META.ticketStatus.subcommands.tickets.options.state.name)
              .setDescription(COMMAND_META.ticketStatus.subcommands.tickets.options.state.description)
              .setRequired(true)
              .addChoices(
                { name: "open", value: OPEN_STATE_VALUE },
                { name: "closed", value: CLOSED_STATE_VALUE }
              )
          )
          .addStringOption((option) => {
            let nextOption = option
              .setName(COMMAND_META.ticketStatus.subcommands.tickets.options.type.name)
              .setDescription(COMMAND_META.ticketStatus.subcommands.tickets.options.type.description)
              .setRequired(false)
              .addChoices({ name: "all ticket types", value: ALL_TICKET_TYPES_VALUE });

            for (const ticketType of TICKET_TYPE_CHOICES) {
              nextOption = nextOption.addChoices({
                name: ticketType.label,
                value: ticketType.value
              });
            }

            return nextOption;
          })
      )
      .addSubcommand((subcommand) =>
        subcommand
          .setName(COMMAND_META.ticketStatus.subcommands.refresh.name)
          .setDescription(COMMAND_META.ticketStatus.subcommands.refresh.description)
      );

    return builder;
  })(),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.inGuildOnly)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!canUseTicketStatusCommand(interaction)) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.staffOnly)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand(true);

    if (subcommand === COMMAND_META.ticketStatus.subcommands.panel.name) {
      if (!canManageAllTicketStatuses(interaction)) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.adminOnly)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const explicitChannel = interaction.options.getChannel(
        COMMAND_META.ticketStatus.subcommands.panel.options.channel.name
      );
      const targetChannel = await resolvePanelChannel(interaction, explicitChannel);
      if (!targetChannel?.isTextBased?.()) {
        await interaction.editReply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.invalidChannel)]
        });
        return;
      }

      await saveTicketStatusPanelState({
        guildId: interaction.guildId,
        channelId: targetChannel.id
      });

      const syncResult = await refreshTicketStatusPanel(interaction.client, interaction.guildId, {
        channelId: targetChannel.id
      });
      if (!syncResult?.ok) {
        await interaction.editReply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.panelChannelMissing)]
        });
        return;
      }

      await interaction.editReply({
        embeds: [buildSuccessEmbed(EMBED_COPY.commands.ticketStatus.panelPosted(syncResult.channel))]
      });
      return;
    }

    if (subcommand === COMMAND_META.ticketStatus.subcommands.refresh.name) {
      if (!canManageAllTicketStatuses(interaction)) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.adminOnly)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const currentState = await getEffectiveTicketStatusPanelState(interaction.guildId);
      if (!currentState?.channelId) {
        await interaction.editReply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.panelMissing)]
        });
        return;
      }

      const syncResult = await refreshTicketStatusPanel(interaction.client, interaction.guildId, {
        channelId: currentState.channelId
      });
      if (!syncResult?.ok) {
        await interaction.editReply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.panelChannelMissing)]
        });
        return;
      }

      await interaction.editReply({
        embeds: [buildSuccessEmbed(EMBED_COPY.commands.ticketStatus.refreshed(syncResult.channel))]
      });
      return;
    }

    if (subcommand === COMMAND_META.ticketStatus.subcommands.set.name) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const targetStatus = interaction.options.getString(
        COMMAND_META.ticketStatus.subcommands.set.options.status.name,
        true
      );
      const requestedCreatorKey = interaction.options.getString(
        COMMAND_META.ticketStatus.subcommands.set.options.creator.name
      );

      let targetCreator =
        (requestedCreatorKey && getTicketStatusCreatorByKey(requestedCreatorKey)) ||
        getTicketStatusCreatorByUserId(interaction.user.id);

      if (requestedCreatorKey && !canManageAllTicketStatuses(interaction)) {
        const ownCreator = getTicketStatusCreatorByUserId(interaction.user.id);
        if (!ownCreator || ownCreator.key !== requestedCreatorKey) {
          await interaction.editReply({
            embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.adminOnly)]
          });
          return;
        }
      }

      if (!targetCreator && canManageAllTicketStatuses(interaction) && requestedCreatorKey) {
        targetCreator = getTicketStatusCreatorByKey(requestedCreatorKey);
      }

      if (!targetCreator && canManageAllTicketStatuses(interaction) && !requestedCreatorKey) {
        await interaction.editReply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.creatorRequired)]
        });
        return;
      }

      if (!targetCreator) {
        await interaction.editReply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.invalidCreator)]
        });
        return;
      }

      const currentState = await getEffectiveTicketStatusPanelState(interaction.guildId);
      const nextCreatorStatuses = {
        ...currentState.creatorStatuses,
        [targetCreator.key]: {
          status: targetStatus
        }
      };

      const savedState = await saveTicketStatusPanelState({
        guildId: interaction.guildId,
        channelId: currentState.channelId,
        scheduleMessageId: currentState.scheduleMessageId,
        statusMessageId: currentState.statusMessageId,
        ticketsOpen: currentState.ticketsOpen,
        creatorStatuses: nextCreatorStatuses
      });

      if (savedState?.channelId) {
        await refreshTicketStatusPanel(interaction.client, interaction.guildId, {
          channelId: savedState.channelId
        }).catch(() => null);
      }

      const replyMessage =
        savedState?.ticketsOpen === false
          ? `${EMBED_COPY.commands.ticketStatus.statusSaved(targetCreator.label, targetStatus)}\n\n-# ${PLAIN_TEXT_COPY.commands.ticketStatus.statusSavedWhileClosed}`
          : EMBED_COPY.commands.ticketStatus.statusSaved(targetCreator.label, targetStatus);

      await interaction.editReply({
        embeds: [buildSuccessEmbed(replyMessage)]
      });
      return;
    }

    if (subcommand === COMMAND_META.ticketStatus.subcommands.tickets.name) {
      if (!canManageAllTicketStatuses(interaction)) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.ticketStatus.adminOnly)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const stateValue = interaction.options.getString(
        COMMAND_META.ticketStatus.subcommands.tickets.options.state.name,
        true
      );
      const requestedType = interaction.options.getString(
        COMMAND_META.ticketStatus.subcommands.tickets.options.type.name
      );
      const ticketsOpen = stateValue !== CLOSED_STATE_VALUE;
      const currentState = await getEffectiveTicketStatusPanelState(interaction.guildId);
      const isAllTicketTypes = !requestedType || requestedType === ALL_TICKET_TYPES_VALUE;
      const nextTicketTypeStates = {
        ...currentState.ticketTypeStates
      };

      if (isAllTicketTypes) {
        for (const ticketType of TICKET_TYPE_CHOICES) {
          nextTicketTypeStates[ticketType.value] = ticketsOpen;
        }
      } else {
        nextTicketTypeStates[requestedType] = ticketsOpen;
      }

      const savedState = await saveTicketStatusPanelState({
        guildId: interaction.guildId,
        channelId: currentState.channelId,
        scheduleMessageId: currentState.scheduleMessageId,
        statusMessageId: currentState.statusMessageId,
        ticketsOpen: isAllTicketTypes ? ticketsOpen : currentState.ticketsOpen,
        creatorStatuses: currentState.creatorStatuses,
        ticketTypeStates: nextTicketTypeStates
      });

      if (savedState?.channelId) {
        await refreshTicketStatusPanel(interaction.client, interaction.guildId, {
          channelId: savedState.channelId
        }).catch(() => null);
      }

      await interaction.editReply({
        embeds: [
          buildSuccessEmbed(
            isAllTicketTypes
              ? EMBED_COPY.commands.ticketStatus.ticketsStateSaved(ticketsOpen ? "open" : "closed")
              : EMBED_COPY.commands.ticketStatus.ticketTypeStateSaved(
                  getTicketTypeStatusLabel(requestedType),
                  ticketsOpen ? "open" : "closed"
                )
          )
        ]
      });
    }
  }
};
