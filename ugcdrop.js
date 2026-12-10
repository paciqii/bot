const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  ChannelType,
  AttachmentBuilder
} = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { downloadPersistentImage, isSupportedImageAttachment } = require("../utils/persistentImage");

const GROUP_LINK = "https://www.roblox.com/share/g/448336506";

function normalizeLink(rawLink) {
  const link = String(rawLink || "").trim();
  if (!link) return null;

  try {
    const parsed = new URL(link);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function buildDropDescription(links) {
  const validLinks = links.filter(l => l);
  if (validLinks.length === 0) return "";

  let dropsList = "";
  validLinks.forEach((link, index) => {
    const dropNum = String(index + 1).padStart(2, "0");
    dropsList += `┊ [Drop ${dropNum} — don't miss out](${link})\n`;
  });

  return EMBED_COPY.commands.ugcDrop.body({
    dropsList,
    groupLink: GROUP_LINK
  }).trim();
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.ugcDrop.name)
    .setDescription(COMMAND_META.ugcDrop.description)
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.ugcDrop.options.link1.name)
        .setDescription(COMMAND_META.ugcDrop.options.link1.description)
        .setRequired(true)
    )
    .addChannelOption((option) =>
      option
        .setName(COMMAND_META.ugcDrop.options.channel.name)
        .setDescription(COMMAND_META.ugcDrop.options.channel.description)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.ugcDrop.options.link2.name)
        .setDescription(COMMAND_META.ugcDrop.options.link2.description)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.ugcDrop.options.link3.name)
        .setDescription(COMMAND_META.ugcDrop.options.link3.description)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.ugcDrop.options.link4.name)
        .setDescription(COMMAND_META.ugcDrop.options.link4.description)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.ugcDrop.options.link5.name)
        .setDescription(COMMAND_META.ugcDrop.options.link5.description)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.ugcDrop.options.link6.name)
        .setDescription(COMMAND_META.ugcDrop.options.link6.description)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.ugcDrop.options.link7.name)
        .setDescription(COMMAND_META.ugcDrop.options.link7.description)
        .setRequired(false)
    )
    .addAttachmentOption((option) =>
      option
        .setName(COMMAND_META.ugcDrop.options.photo.name)
        .setDescription(COMMAND_META.ugcDrop.options.photo.description)
        .setRequired(false)
    ),

  async execute(interaction) {
    const link1Input = interaction.options.getString("link1", true);
    const link2Input = interaction.options.getString("link2");
    const link3Input = interaction.options.getString("link3");
    const link4Input = interaction.options.getString("link4");
    const link5Input = interaction.options.getString("link5");
    const link6Input = interaction.options.getString("link6");
    const link7Input = interaction.options.getString("link7");
    const targetChannel = interaction.options.getChannel("channel", true);

    const link1 = normalizeLink(link1Input);
    if (!link1) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.ugcDrop.invalidLink1,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const links = [link1];
    if (link2Input) {
      const link2 = normalizeLink(link2Input);
      if (link2) links.push(link2);
    }
    if (link3Input) {
      const link3 = normalizeLink(link3Input);
      if (link3) links.push(link3);
    }
    if (link4Input) {
      const link4 = normalizeLink(link4Input);
      if (link4) links.push(link4);
    }
    if (link5Input) {
      const link5 = normalizeLink(link5Input);
      if (link5) links.push(link5);
    }
    if (link6Input) {
      const link6 = normalizeLink(link6Input);
      if (link6) links.push(link6);
    }
    if (link7Input) {
      const link7 = normalizeLink(link7Input);
      if (link7) links.push(link7);
    }

    if (!targetChannel?.isTextBased()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.ugcDrop.invalidChannel,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const photo = interaction.options.getAttachment("photo");
    if (photo && !isSupportedImageAttachment(photo)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.ugcDrop.invalidPhoto,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    let savedPhoto = null;
    if (photo) {
      try {
        savedPhoto = await downloadPersistentImage(photo, { prefix: "ugc-drop" });
      } catch (error) {
        await interaction.editReply({
          content: error?.message || PLAIN_TEXT_COPY.commands.ugcDrop.photoDownloadFailed
        });
        return;
      }
    }

    const embed = new EmbedBuilder()
      .setColor(0xffedfa)
      .setDescription(buildDropDescription(links))
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    if (savedPhoto) embed.setImage(`attachment://${savedPhoto.filename}`);

    try {
      await targetChannel.send({
        embeds: [embed],
        files: savedPhoto
          ? [new AttachmentBuilder(savedPhoto.buffer, { name: savedPhoto.filename })]
          : []
      });
      await interaction.editReply({ content: PLAIN_TEXT_COPY.commands.ugcDrop.sent(targetChannel, links.length) });
    } catch (error) {
      await interaction.editReply({ content: PLAIN_TEXT_COPY.commands.ugcDrop.sendFailed });
    }
  }
};

