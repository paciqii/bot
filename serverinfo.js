const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  ChannelType
} = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.serverInfoError(message));
}

function prettifyVerificationLevel(value) {
  return String(value || "unknown")
    .replaceAll("_", " ")
    .toLowerCase();
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.serverInfo.name)
    .setDescription(COMMAND_META.serverInfo.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply();

    const guild = interaction.guild;
    const owner = await guild.fetchOwner().catch(() => null);
    await guild.members.fetch().catch(() => null);

    let humans = 0;
    let bots = 0;
    for (const member of guild.members.cache.values()) {
      if (member.user?.bot) bots += 1;
      else humans += 1;
    }

    let textChannels = 0;
    let voiceChannels = 0;
    let forumChannels = 0;
    let stageChannels = 0;
    let categoryChannels = 0;
    let threadChannels = 0;

    for (const channel of guild.channels.cache.values()) {
      if (
        channel.type === ChannelType.GuildText ||
        channel.type === ChannelType.GuildAnnouncement
      ) {
        textChannels += 1;
        continue;
      }
      if (channel.type === ChannelType.GuildVoice) {
        voiceChannels += 1;
        continue;
      }
      if (channel.type === ChannelType.GuildForum) {
        forumChannels += 1;
        continue;
      }
      if (channel.type === ChannelType.GuildStageVoice) {
        stageChannels += 1;
        continue;
      }
      if (channel.type === ChannelType.GuildCategory) {
        categoryChannels += 1;
        continue;
      }
      if (
        channel.type === ChannelType.PublicThread ||
        channel.type === ChannelType.PrivateThread ||
        channel.type === ChannelType.AnnouncementThread
      ) {
        threadChannels += 1;
      }
    }

    const createdUnix = Math.floor(guild.createdTimestamp / 1000);
    const boostCount = guild.premiumSubscriptionCount || 0;
    const boostTier = guild.premiumTier || 0;
    const vanityCode = guild.vanityURLCode ? `discord.gg/${guild.vanityURLCode}` : "none";

    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(
        EMBED_COPY.commands.serverInfo({
          guildName: guild.name,
          guildId: guild.id,
          ownerMention: owner ? `<@${owner.id}>` : "unknown",
          createdUnix,
          memberCount: guild.memberCount,
          humans,
          bots,
          channelCount: guild.channels.cache.size,
          textChannels,
          voiceChannels,
          forumChannels,
          stageChannels,
          categoryChannels,
          threadChannels,
          roleCount: guild.roles.cache.size,
          boostCount,
          boostTier,
          verificationLevel: prettifyVerificationLevel(guild.verificationLevel),
          vanityCode
        })
      )
      .setFooter({ text: EMBED_COPY.shared.footers.default })
      .setTimestamp();

    const iconUrl = guild.iconURL({ extension: "png", size: 512 });
    if (iconUrl) embed.setThumbnail(iconUrl);

    await interaction.editReply({ embeds: [embed] });
  }
};

