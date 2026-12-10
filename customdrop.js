const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ModalBuilder,
  LabelBuilder,
  FileUploadBuilder,
  TextInputBuilder,
  TextInputStyle
} = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { downloadPersistentImage, isSupportedImageAttachment } = require("../utils/persistentImage");

const THEME_COLOR = 0xffedfa;
const MAX_LINKS = 7;
const MAX_EXTRA_EMBEDS = 8;
const DRAFT_TTL_MS = 60 * 60 * 1000;
const EDITOR_PREFIX = "customdrop:";

function getDraftStore(client) {
  if (!(client.customDropDrafts instanceof Map)) client.customDropDrafts = new Map();
  const now = Date.now();
  for (const [draftId, draft] of client.customDropDrafts) {
    if (Number(draft?.expiresAtMs || 0) <= now) client.customDropDrafts.delete(draftId);
  }
  return client.customDropDrafts;
}

function getOwnedDraft(interaction, draftId) {
  const draft = getDraftStore(interaction.client).get(draftId) || null;
  if (!draft) return null;
  if (draft.ownerId !== interaction.user.id || draft.guildId !== interaction.guildId) return null;
  return draft;
}

function refreshDraft(draft) {
  draft.expiresAtMs = Date.now() + DRAFT_TTL_MS;
}

function parseEditorCustomId(customId) {
  const value = String(customId || "");
  if (!value.startsWith(EDITOR_PREFIX)) return null;
  const separatorIndex = value.indexOf(":", EDITOR_PREFIX.length);
  if (separatorIndex < 0) return null;
  return {
    draftId: value.slice(EDITOR_PREFIX.length, separatorIndex),
    action: value.slice(separatorIndex + 1)
  };
}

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

function parseCustomLinks(rawLinks) {
  const lines = String(rawLinks || "")
    .split(/\r?\n|;;+/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length > MAX_LINKS) {
    return { links: [], error: PLAIN_TEXT_COPY.commands.customDrop.tooManyLinks(MAX_LINKS) };
  }

  const links = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const separatorIndex = line.indexOf("|");
    const hasCustomLabel = separatorIndex >= 0;
    const labelInput = hasCustomLabel ? line.slice(0, separatorIndex).trim() : `link ${index + 1}`;
    const urlInput = hasCustomLabel ? line.slice(separatorIndex + 1).trim() : line;
    const url = normalizeLink(urlInput);
    const label = labelInput.replace(/[\[\]\r\n]/g, "").trim().slice(0, 80);

    if (!url || !label) {
      return { links: [], error: PLAIN_TEXT_COPY.commands.customDrop.invalidLinkLine(index + 1) };
    }

    links.push({ label, url });
  }

  return { links, error: null };
}

function buildLinksText(links) {
  return links.map((link) => `♡ [${link.label}](${link.url})`).join("\n");
}

function serializeCustomLinks(links) {
  return links.map((link) => `${link.label} | ${link.url}`).join(" ;; ");
}

function buildMainDescription(draft) {
  return EMBED_COPY.commands.customDrop.body({
    message: draft.message,
    linksText: buildLinksText(draft.links)
  });
}

function hasMainEmbed(draft) {
  return Boolean(buildMainDescription(draft).trim() || draft.image);
}

function buildMainEmbed(draft, { preview = false } = {}) {
  const embed = new EmbedBuilder().setColor(THEME_COLOR).setFooter({ text: EMBED_COPY.shared.footers.default });
  const description = buildMainDescription(draft).trim();
  if (description) embed.setDescription(description);
  if (draft.image) {
    embed.setImage(preview ? draft.image.previewUrl : `attachment://${draft.image.filename}`);
  }
  return embed;
}

function buildTextEmbed(description) {
  return new EmbedBuilder().setColor(THEME_COLOR).setDescription(description);
}

function buildEditorStatusEmbed(draft) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      EMBED_COPY.commands.customDrop.editorPanel({
        targetChannel: draft.targetChannel,
        pingEnabled: draft.pingEnabled,
        plainMessageSet: Boolean(draft.plainMessage),
        linkCount: draft.links.length,
        imageSet: Boolean(draft.image),
        aboveCount: draft.above.length,
        belowCount: draft.below.length,
        maximumExtras: MAX_EXTRA_EMBEDS
      })
    );
}

function summarizeExtraEmbed(value) {
  const summary = String(value || "")
    .replace(/\s+/g, " ")
    .trim();
  return summary.length > 80 ? `${summary.slice(0, 77)}...` : summary || "empty embed";
}

function buildExtraEmbedEditorRow(draft, editorPrefix) {
  const options = [
    ...draft.above.map((value, index) =>
      new StringSelectMenuOptionBuilder()
        .setLabel(`above embed ${index + 1}`)
        .setDescription(summarizeExtraEmbed(value))
        .setValue(`above:${index}`)
    ),
    ...draft.below.map((value, index) =>
      new StringSelectMenuOptionBuilder()
        .setLabel(`below embed ${index + 1}`)
        .setDescription(summarizeExtraEmbed(value))
        .setValue(`below:${index}`)
    )
  ];
  if (!options.length) return null;

  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`${editorPrefix}edit_extra`)
      .setPlaceholder(PLAIN_TEXT_COPY.commands.customDrop.buttons.editExtra)
      .setMinValues(1)
      .setMaxValues(1)
      .addOptions(options)
  );
}

function buildEditorComponents(draft, editorPrefix) {
  const buttons = PLAIN_TEXT_COPY.commands.customDrop.buttons;
  const rows = [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${editorPrefix}edit_plain`)
        .setLabel(buttons.editPlain)
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`${editorPrefix}edit_main`)
        .setLabel(buttons.editMain)
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`${editorPrefix}edit_links`)
        .setLabel(buttons.editLinks)
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`${editorPrefix}add_above`)
        .setLabel(buttons.addAbove)
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${editorPrefix}add_below`)
        .setLabel(buttons.addBelow)
        .setStyle(ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${editorPrefix}upload_image`)
        .setLabel(draft.image ? buttons.replaceImage : buttons.uploadImage)
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`${editorPrefix}remove_image`)
        .setLabel(buttons.removeImage)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(!draft.image),
      new ButtonBuilder()
        .setCustomId(`${editorPrefix}toggle_ping`)
        .setLabel(draft.pingEnabled ? buttons.pingsOn : buttons.pingsOff)
        .setStyle(draft.pingEnabled ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${editorPrefix}send`)
        .setLabel(buttons.send)
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`${editorPrefix}cancel`)
        .setLabel(buttons.cancel)
        .setStyle(ButtonStyle.Danger)
    )
  ];

  const extraEditorRow = buildExtraEmbedEditorRow(draft, editorPrefix);
  if (extraEditorRow) rows.push(extraEditorRow);
  return rows;
}

function buildEditorPayload(draft, editorPrefix) {
  const mainEmbeds = hasMainEmbed(draft) ? [buildMainEmbed(draft, { preview: true })] : [];
  return {
    content: buildTopContent(draft),
    embeds: [
      ...draft.above.map(buildTextEmbed),
      ...mainEmbeds,
      ...draft.below.map(buildTextEmbed),
      buildEditorStatusEmbed(draft)
    ],
    components: buildEditorComponents(draft, editorPrefix),
    allowedMentions: { parse: [], roles: [], users: [], repliedUser: false }
  };
}

function buildEditorModal(customId, action, currentValue = "") {
  const modalCopy = PLAIN_TEXT_COPY.commands.customDrop.modal;
  const isEditingMain = action === "edit_main";
  const isEditingPlain = action === "edit_plain";
  const isEditingLinks = action === "edit_links";
  const isEditingExistingExtra = action.startsWith("edit_above_") || action.startsWith("edit_below_");
  const maxLength = isEditingPlain ? 2000 : isEditingMain || isEditingLinks ? 3500 : 4000;
  const input = new TextInputBuilder()
    .setCustomId("content")
    .setLabel(
      isEditingPlain
        ? modalCopy.plainLabel
        : isEditingMain
          ? modalCopy.mainLabel
          : isEditingLinks
            ? modalCopy.linksLabel
            : modalCopy.extraLabel
    )
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(!(isEditingPlain || isEditingMain || isEditingLinks || isEditingExistingExtra))
    .setMaxLength(maxLength);
  if (currentValue) input.setValue(currentValue.slice(0, maxLength));

  return new ModalBuilder()
    .setCustomId(customId)
    .setTitle(
      isEditingPlain
        ? modalCopy.plainTitle
        : isEditingMain
          ? modalCopy.mainTitle
          : isEditingLinks
            ? modalCopy.linksTitle
            : isEditingExistingExtra
              ? modalCopy.editExtraTitle
              : modalCopy.extraTitle
    )
    .addComponents(new ActionRowBuilder().addComponents(input));
}

function buildImageUploadModal(customId) {
  const modalCopy = PLAIN_TEXT_COPY.commands.customDrop.modal;
  return new ModalBuilder()
    .setCustomId(customId)
    .setTitle(modalCopy.imageTitle)
    .addLabelComponents(
      new LabelBuilder()
        .setLabel(modalCopy.imageLabel)
        .setDescription(modalCopy.imageDescription)
        .setFileUploadComponent(
          new FileUploadBuilder()
            .setCustomId("image")
            .setMinValues(1)
            .setMaxValues(1)
            .setRequired(true)
        )
    );
}

function collectMentionIds(descriptions, pattern) {
  return [
    ...new Set(
      descriptions.flatMap((description) =>
        Array.from(String(description || "").matchAll(pattern), (match) => match[1])
      )
    )
  ];
}

function getDraftMentionIds(draft) {
  const descriptions = [draft.plainMessage, ...draft.above, buildMainDescription(draft), ...draft.below];
  return {
    roleIds: collectMentionIds(descriptions, /<@&(\d{17,20})>/g),
    userIds: collectMentionIds(descriptions, /<@!?(\d{17,20})>/g)
  };
}

function buildTopContent(draft) {
  const plainMessage = String(draft.plainMessage || "").trim();
  if (!draft.pingEnabled) return plainMessage;

  const { roleIds, userIds } = getDraftMentionIds(draft);
  const pingLine = [
    ...roleIds.map((roleId) => `<@&${roleId}>`),
    ...userIds.map((userId) => `<@${userId}>`)
  ].join(" ");
  const plainWithoutMentions = plainMessage
    .replace(/<@&\d{17,20}>/g, "")
    .replace(/<@!?\d{17,20}>/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
  return [pingLine, plainWithoutMentions].filter(Boolean).join("\n");
}

function buildFinalPayload(draft) {
  const { roleIds, userIds } = getDraftMentionIds(draft);
  const mainEmbeds = hasMainEmbed(draft) ? [buildMainEmbed(draft)] : [];
  const payload = {
    embeds: [
      ...draft.above.map(buildTextEmbed),
      ...mainEmbeds,
      ...draft.below.map(buildTextEmbed)
    ],
    files: draft.image
      ? [new AttachmentBuilder(draft.image.buffer, { name: draft.image.filename })]
      : [],
    allowedMentions: {
      parse: [],
      roles: draft.pingEnabled ? roleIds : [],
      users: draft.pingEnabled ? userIds : [],
      repliedUser: false
    }
  };
  const content = buildTopContent(draft);
  if (content) {
    payload.content = content;
  }

  return payload;
}

async function handleCustomDropButton(interaction) {
  const parsedId = parseEditorCustomId(interaction.customId);
  if (!parsedId || parsedId.action.startsWith("modal_")) return false;

  const draft = getOwnedDraft(interaction, parsedId.draftId);
  if (!draft) {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.customDrop.editorExpired,
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const { action } = parsedId;
  const editorPrefix = `${EDITOR_PREFIX}${draft.id}:`;
  if (["edit_plain", "edit_main", "edit_links", "add_above", "add_below"].includes(action)) {
    if (
      ["add_above", "add_below"].includes(action) &&
      draft.above.length + draft.below.length >= MAX_EXTRA_EMBEDS
    ) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.customDrop.extraEmbedLimit(MAX_EXTRA_EMBEDS),
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    refreshDraft(draft);
    const currentValue =
      action === "edit_plain"
        ? draft.plainMessage
        : action === "edit_main"
          ? draft.message
          : action === "edit_links"
            ? serializeCustomLinks(draft.links)
            : "";
    await interaction.showModal(
      buildEditorModal(`${editorPrefix}modal_${action}`, action, currentValue)
    );
    return true;
  }

  if (action === "upload_image") {
    refreshDraft(draft);
    await interaction.showModal(buildImageUploadModal(`${editorPrefix}modal_upload_image`));
    return true;
  }

  if (action === "remove_image") draft.image = null;
  else if (action === "toggle_ping") draft.pingEnabled = !draft.pingEnabled;
  else if (action === "cancel") {
    getDraftStore(interaction.client).delete(draft.id);
    await interaction.update({
      content: PLAIN_TEXT_COPY.commands.customDrop.canceled,
      embeds: [],
      components: []
    });
    return true;
  } else if (action === "send") {
    const finalPayload = buildFinalPayload(draft);
    if (!finalPayload.content && !finalPayload.embeds.length) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.customDrop.emptyDraft,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    await interaction.deferUpdate();
    try {
      await draft.targetChannel.send(finalPayload);
      getDraftStore(interaction.client).delete(draft.id);
      await interaction.editReply({
        content: PLAIN_TEXT_COPY.commands.customDrop.sent(
          draft.targetChannel,
          draft.links.length,
          draft.above.length + draft.below.length,
          draft.pingEnabled
        ),
        embeds: [],
        components: []
      });
    } catch {
      await interaction.followUp({
        content: PLAIN_TEXT_COPY.commands.customDrop.sendFailed,
        flags: MessageFlags.Ephemeral
      });
    }
    return true;
  } else {
    return false;
  }

  refreshDraft(draft);
  await interaction.update(buildEditorPayload(draft, editorPrefix));
  return true;
}

async function handleCustomDropSelect(interaction) {
  const parsedId = parseEditorCustomId(interaction.customId);
  if (!parsedId || parsedId.action !== "edit_extra") return false;

  const draft = getOwnedDraft(interaction, parsedId.draftId);
  if (!draft) {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.customDrop.editorExpired,
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const selected = String(interaction.values?.[0] || "");
  const match = selected.match(/^(above|below):(\d+)$/);
  const location = match?.[1];
  const index = Number(match?.[2]);
  const embeds = location === "above" ? draft.above : location === "below" ? draft.below : null;
  if (!embeds || !Number.isInteger(index) || index < 0 || index >= embeds.length) {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.customDrop.embedNoLongerExists,
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  refreshDraft(draft);
  const editorPrefix = `${EDITOR_PREFIX}${draft.id}:`;
  await interaction.showModal(
    buildEditorModal(
      `${editorPrefix}modal_edit_${location}_${index}`,
      `edit_${location}_${index}`,
      embeds[index]
    )
  );
  return true;
}

async function handleCustomDropModal(interaction) {
  const parsedId = parseEditorCustomId(interaction.customId);
  if (!parsedId || !parsedId.action.startsWith("modal_")) return false;

  const draft = getOwnedDraft(interaction, parsedId.draftId);
  if (!draft) {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.customDrop.editorExpired,
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const action = parsedId.action.slice("modal_".length);
  const editorPrefix = `${EDITOR_PREFIX}${draft.id}:`;
  if (action === "upload_image") {
    const attachment = interaction.fields.getUploadedFiles("image", true)?.first?.() || null;
    if (!attachment || !isSupportedImageAttachment(attachment)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.customDrop.invalidImage,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    await interaction.deferUpdate();
    try {
      const downloadedImage = await downloadPersistentImage(attachment, { prefix: "custom-drop" });
      draft.image = { ...downloadedImage, previewUrl: attachment.url };
      refreshDraft(draft);
      await interaction.editReply(buildEditorPayload(draft, editorPrefix));
    } catch (error) {
      await interaction.followUp({
        content: error?.message || PLAIN_TEXT_COPY.commands.customDrop.imageDownloadFailed,
        flags: MessageFlags.Ephemeral
      });
    }
    return true;
  }

  const newContent = interaction.fields.getTextInputValue("content").trim();
  if (action === "edit_plain") {
    draft.plainMessage = newContent;
  } else if (action === "edit_main") {
    const previousMessage = draft.message;
    draft.message = newContent;
    if (buildMainDescription(draft).length > 4096) {
      draft.message = previousMessage;
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.customDrop.tooLong,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }
  } else if (action === "edit_links") {
    const parsedLinks = parseCustomLinks(newContent);
    if (parsedLinks.error) {
      await interaction.reply({ content: parsedLinks.error, flags: MessageFlags.Ephemeral });
      return true;
    }

    const previousLinks = draft.links;
    draft.links = parsedLinks.links;
    if (buildMainDescription(draft).length > 4096) {
      draft.links = previousLinks;
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.customDrop.tooLong,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }
  } else if (action === "add_above") {
    if (draft.above.length + draft.below.length >= MAX_EXTRA_EMBEDS) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.customDrop.extraEmbedLimit(MAX_EXTRA_EMBEDS),
        flags: MessageFlags.Ephemeral
      });
      return true;
    }
    draft.above.push(newContent);
  } else if (action === "add_below") {
    if (draft.above.length + draft.below.length >= MAX_EXTRA_EMBEDS) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.customDrop.extraEmbedLimit(MAX_EXTRA_EMBEDS),
        flags: MessageFlags.Ephemeral
      });
      return true;
    }
    draft.below.push(newContent);
  } else {
    const editMatch = action.match(/^edit_(above|below)_(\d+)$/);
    const location = editMatch?.[1];
    const index = Number(editMatch?.[2]);
    const embeds = location === "above" ? draft.above : location === "below" ? draft.below : null;
    if (!embeds || !Number.isInteger(index) || index < 0 || index >= embeds.length) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.customDrop.embedNoLongerExists,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (newContent) embeds[index] = newContent;
    else embeds.splice(index, 1);
  }

  refreshDraft(draft);
  await interaction.update(buildEditorPayload(draft, editorPrefix));
  return true;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.customDrop.name)
    .setDescription(COMMAND_META.customDrop.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.customDrop.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const targetChannel = interaction.channel;

    if (!targetChannel?.isTextBased?.()) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.customDrop.invalidChannel,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const draft = {
      id: interaction.id,
      ownerId: interaction.user.id,
      guildId: interaction.guildId,
      message: "",
      plainMessage: "",
      links: [],
      image: null,
      targetChannel,
      pingEnabled: false,
      above: [],
      below: [],
      expiresAtMs: Date.now() + DRAFT_TTL_MS
    };
    getDraftStore(interaction.client).set(draft.id, draft);
    await interaction.editReply(buildEditorPayload(draft, `${EDITOR_PREFIX}${draft.id}:`));
  },

  handleCustomDropButton,
  handleCustomDropModal,
  handleCustomDropSelect
};
