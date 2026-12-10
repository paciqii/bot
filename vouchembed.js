const {
  SlashCommandBuilder,
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const {
  getTicketOwnerId
} = require("../utils/vouchRouting");
const { fetchSharedVouchChannel } = require("../utils/vouchSystem");

function buildVouchEmbed() {
  return new EmbedBuilder()
    .setColor(0xffedfa)
    .setDescription(EMBED_COPY.commands.vouchEmbed.reminder())
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.vouchEmbed.name)
    .setDescription(COMMAND_META.vouchEmbed.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.vouchEmbed.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const ticketOwnerId = getTicketOwnerId(interaction.client, interaction.channel);
    const sharedVouchChannel = await fetchSharedVouchChannel(interaction.guild).catch(() => null);
    const rows = [];

    if (sharedVouchChannel?.id) {
      const vouchChannelUrl = `https://discord.com/channels/${interaction.guild.id}/${sharedVouchChannel.id}`;
      rows.push(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setLabel(PLAIN_TEXT_COPY.commands.vouchEmbed.buttonLabel)
            .setStyle(ButtonStyle.Link)
            .setURL(vouchChannelUrl)
        )
      );
    }

    await interaction.channel.send({
      content: ticketOwnerId ? `<@${ticketOwnerId}>` : undefined,
      embeds: [buildVouchEmbed()],
      components: rows,
      allowedMentions: ticketOwnerId ? { users: [ticketOwnerId], roles: [], repliedUser: false } : undefined
    });

    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.vouchEmbed.sent,
      flags: MessageFlags.Ephemeral
    });
  }
};

