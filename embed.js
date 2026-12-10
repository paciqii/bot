const {
  SlashCommandBuilder,
  EmbedBuilder,
  ChannelType,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  AttachmentBuilder
} = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { downloadPersistentImage, isSupportedImageAttachment } = require("../utils/persistentImage");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.embed.error(message));
}

function buildSuccessEmbed(targetChannel) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.embed.success(targetChannel))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildPromptEmbed(targetChannel) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.embed.prompt(targetChannel))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildEditorPanelEmbed(targetChannel, draft) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.embed.editorPanel(targetChannel, draft))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function buildDraftEmbed(draft, { preview = false } = {}) {
  const embed = new EmbedBuilder().setColor(THEME_COLOR).setDescription(draft.description);
  if (draft.footer) embed.setFooter({ text: draft.footer });
  if (draft.timestamp) embed.setTimestamp();
  if (draft.image) {
    embed.setImage(preview ? draft.image.previewUrl : `attachment://${draft.image.filename}`);
  }
  return embed;
}

function buildEditorComponents(draft) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("embed:footer")
        .setLabel(PLAIN_TEXT_COPY.commands.embed.buttons.footer)
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId("embed:timestamp")
        .setLabel(
          draft.timestamp
            ? PLAIN_TEXT_COPY.commands.embed.buttons.timestampOn
            : PLAIN_TEXT_COPY.commands.embed.buttons.timestampOff
        )
        .setStyle(draft.timestamp ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("embed:save")
        .setLabel(PLAIN_TEXT_COPY.commands.embed.buttons.save)
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId("embed:cancel")
        .setLabel(PLAIN_TEXT_COPY.commands.embed.buttons.cancel)
        .setStyle(ButtonStyle.Danger)
    )
  ];
}

function buildCanceledEmbed() {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.embed.canceled());
}

function buildFooterModal(customId, currentFooter) {
  return new ModalBuilder()
    .setCustomId(customId)
    .setTitle(PLAIN_TEXT_COPY.commands.embed.modal.title)
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("footer_text")
          .setLabel(PLAIN_TEXT_COPY.commands.embed.modal.footerLabel)
          .setStyle(TextInputStyle.Short)
          .setRequired(false)
          .setMaxLength(2048)
          .setValue(String(currentFooter || "").slice(0, 2048))
      )
    );
}

function unwrapCodeBlock(input) {
  const value = String(input || "").trim();
  const match = value.match(/^```(?:[a-zA-Z]+)?\n([\s\S]*?)\n```$/);
  if (match) return match[1].trim();
  return value;
}
module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.embed.name)
    .setDescription(COMMAND_META.embed.description)
    .addChannelOption((option) =>
      option
        .setName(COMMAND_META.embed.options.channel.name)
        .setDescription(COMMAND_META.embed.options.channel.description)
        .addChannelTypes(
          ChannelType.GuildText,
          ChannelType.GuildAnnouncement,
          ChannelType.PublicThread,
          ChannelType.PrivateThread,
          ChannelType.AnnouncementThread
        )
        .setRequired(false)
    )
    .addAttachmentOption((option) =>
      option
        .setName(COMMAND_META.embed.options.image.name)
        .setDescription(COMMAND_META.embed.options.image.description)
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.inGuildOnly)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetChannel = interaction.options.getChannel("channel") || interaction.channel;
    const selectedImage = interaction.options.getAttachment(COMMAND_META.embed.options.image.name);

    if (!targetChannel?.isTextBased?.()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.invalidChannel)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (selectedImage && !isSupportedImageAttachment(selectedImage)) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.invalidImage)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!interaction.channel || typeof interaction.channel.awaitMessages !== "function") {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.unreadableFollowupChannel)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.reply({
      embeds: [buildPromptEmbed(targetChannel)],
      flags: MessageFlags.Ephemeral
    });

    const collected = await interaction.channel
      .awaitMessages({
        max: 1,
        time: 180000,
        filter: (message) =>
          message.author.id === interaction.user.id &&
          message.channelId === interaction.channelId &&
          !message.author.bot
      })
      .catch(() => null);

    const templateMessage = collected?.first?.();
    if (!templateMessage) {
      await interaction.followUp({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.timedOutWaiting)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (templateMessage.content.trim().toLowerCase() === "cancel") {
      await interaction.followUp({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.canceled)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const description = unwrapCodeBlock(templateMessage.content);
    if (!description.trim()) {
      await interaction.followUp({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.emptyPastedText)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (description.length > 4096) {
      await interaction.followUp({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.descriptionTooLong)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const pastedImage = Array.from(templateMessage.attachments?.values?.() || []).find((attachment) =>
      isSupportedImageAttachment(attachment)
    );
    const imageAttachment = selectedImage || pastedImage || null;
    let savedImage = null;
    if (imageAttachment) {
      try {
        const downloaded = await downloadPersistentImage(imageAttachment, { prefix: "custom-embed" });
        savedImage = { ...downloaded, previewUrl: imageAttachment.url };
      } catch (error) {
        await interaction.followUp({
          embeds: [buildErrorEmbed(error?.message || PLAIN_TEXT_COPY.commands.embed.imageDownloadFailed)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }
    }

    const draft = {
      description,
      footer: "",
      timestamp: false,
      image: savedImage
    };

    const editorMessage = await interaction.followUp({
      embeds: [buildEditorPanelEmbed(targetChannel, draft), buildDraftEmbed(draft, { preview: true })],
      components: buildEditorComponents(draft),
      flags: MessageFlags.Ephemeral,
      fetchReply: true
    });

    while (true) {
      const componentInteraction = await editorMessage
        .awaitMessageComponent({
          componentType: ComponentType.Button,
          time: 300000,
          filter: (buttonInteraction) => buttonInteraction.user.id === interaction.user.id
        })
        .catch(() => null);

      if (!componentInteraction) {
        await interaction.followUp({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.editorTimedOut)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (componentInteraction.customId === "embed:footer") {
        const modalCustomId = `embed:footer:${interaction.id}`;
        await componentInteraction.showModal(buildFooterModal(modalCustomId, draft.footer));

        const submittedModal = await componentInteraction
          .awaitModalSubmit({
            time: 120000,
            filter: (modalInteraction) =>
              modalInteraction.user.id === interaction.user.id && modalInteraction.customId === modalCustomId
          })
          .catch(() => null);

        if (!submittedModal) {
          await interaction.followUp({
            embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.footerTimedOut)],
            flags: MessageFlags.Ephemeral
          });
          continue;
        }

        draft.footer = submittedModal.fields.getTextInputValue("footer_text").trim();

        await submittedModal.update({
          embeds: [buildEditorPanelEmbed(targetChannel, draft), buildDraftEmbed(draft, { preview: true })],
          components: buildEditorComponents(draft)
        });
        continue;
      }

      if (componentInteraction.customId === "embed:timestamp") {
        draft.timestamp = !draft.timestamp;
        await componentInteraction.update({
          embeds: [buildEditorPanelEmbed(targetChannel, draft), buildDraftEmbed(draft, { preview: true })],
          components: buildEditorComponents(draft)
        });
        continue;
      }

      if (componentInteraction.customId === "embed:cancel") {
        await componentInteraction.update({
          embeds: [buildCanceledEmbed()],
          components: []
        });
        return;
      }

      if (componentInteraction.customId === "embed:save") {
        try {
          await targetChannel.send({
            embeds: [buildDraftEmbed(draft)],
            files: draft.image
              ? [new AttachmentBuilder(draft.image.buffer, { name: draft.image.filename })]
              : []
          });
        } catch {
          await componentInteraction.reply({
            embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.embed.sendFailed)],
            flags: MessageFlags.Ephemeral
          });
          continue;
        }

        await componentInteraction.update({
          embeds: [buildSuccessEmbed(targetChannel)],
          components: []
        });
        return;
      }
    }
  }
};

