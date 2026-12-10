const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { setTicketCounterTotal } = require("../services/stateStore");
const { getTicketCounterScope } = require("../utils/ticketNaming");
const { memberHasAdminRole } = require("../utils/adminRole");

const TICKET_COUNTER_TYPE_CHOICES = [
  { label: "ugc services", value: "ugc_services" },
  { label: "purchases", value: "discord_services" },
  { label: "goodies & support", value: "goodies_support" }
];

function getTicketCounterLabel(ticketType) {
  return TICKET_COUNTER_TYPE_CHOICES.find((entry) => entry.value === ticketType)?.label || "ticket";
}

module.exports = {
  data: (() => {
    const builder = new SlashCommandBuilder()
      .setName(COMMAND_META.ticketCounter.name)
      .setDescription(COMMAND_META.ticketCounter.description)
      .setDMPermission(false)
      .addStringOption((option) => {
        option
          .setName(COMMAND_META.ticketCounter.options.type.name)
          .setDescription(COMMAND_META.ticketCounter.options.type.description)
          .setRequired(true);

        for (const choice of TICKET_COUNTER_TYPE_CHOICES) {
          option.addChoices({ name: choice.label, value: choice.value });
        }

        return option;
      })
      .addIntegerOption((option) =>
        option
          .setName(COMMAND_META.ticketCounter.options.number.name)
          .setDescription(COMMAND_META.ticketCounter.options.number.description)
          .setRequired(true)
          .setMinValue(0)
      );

    return builder;
  })(),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.ticketCounter.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const member = interaction.member ?? (await interaction.guild.members.fetch(interaction.user.id).catch(() => null));
    if (!memberHasAdminRole(member)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.ticketCounter.adminOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const ticketType = interaction.options.getString(COMMAND_META.ticketCounter.options.type.name, true);
    const number = interaction.options.getInteger(COMMAND_META.ticketCounter.options.number.name, true);
    if (!Number.isSafeInteger(number) || number < 0) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.ticketCounter.invalidNumber,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const result = await setTicketCounterTotal(interaction.guildId, number, getTicketCounterScope(ticketType));
    if (!result?.ok) {
      await interaction.editReply({ content: PLAIN_TEXT_COPY.commands.ticketCounter.saveFailed });
      return;
    }

    await interaction.editReply({
      content: PLAIN_TEXT_COPY.commands.ticketCounter.saved(getTicketCounterLabel(ticketType), result.count)
    });
  }
};
