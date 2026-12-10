const crypto = require("node:crypto");
const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
  PermissionFlagsBits
} = require("discord.js");
const { upsertStickyMessage, deleteStickyMessage } = require("../services/stateStore");
const {
  downloadPersistentImage,
  isSupportedImageAttachment,
  serializePersistentImage
} = require("../utils/persistentImage");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const DRAFT_TTL_MS = 15 * 60 * 1000;
const DRAFT_BUTTON_PREFIX = "sticky:draft:";
const DRAFT_MODAL_PREFIX = "sticky:edit_modal:";
const CLEAR_BUTTON_PREFIX = "sticky:clear:";

function ensureDraftStore(client) {
  if (!(client.stickySlashDrafts instanceof Map)) {
    client.stickySlashDrafts = new Map();
  }

  const now = Date.now();
  for (const [draftId, draft] of client.stickySlashDrafts) {
    if (Number(draft?.expiresAtMs || 0) <= now) {
      client.stickySlashDrafts.delete(draftId);
    }
  }

  return client.stickySlashDrafts;
}

function getGuildStickyMap(client, guildId) {
  if (!(client.stickyMessages instanceof Map)) client.stickyMessages = new Map();
  if (!client.stickyMessages.has(guildId)) client.stickyMessages.set(guildId, new Map());
  return client.stickyMessages.get(guildId);
}

function createDraftId() {
  return crypto.randomBytes(9).toString("base64url");
}

function countRoleMentions(content) {
  return new Set(Array.from(String(content || "").matchAll(/<@&(\d{17,20})>/g), (match) => match[1])).size;
}

function buildStatusEmbed(draft) {
  const roleMentionCount = countRoleMentions(draft.content);
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      [
        "### sticky preview",
        `-# format: **${draft.embed ? "embed" : "normal message"}**`,
        `-# role pings: **${draft.pingRoles ? "on" : "off"}** (${roleMentionCount} role mention${roleMentionCount === 1 ? "" : "s"})`,
        `-# image / GIF: **${draft.media ? "attached" : "none"}**`,
        `-# channel: <#${draft.channelId}>`,
        "",
        "Use the buttons below to edit the text or settings, then press **enable sticky**."
      ].join("\n")
    );
}

function buildDraftComponents(draftId) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${DRAFT_BUTTON_PREFIX}edit:${draftId}`)
        .setLabel("edit message")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${DRAFT_BUTTON_PREFIX}embed:${draftId}`)
        .setLabel("toggle embed")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${DRAFT_BUTTON_PREFIX}ping:${draftId}`)
        .setLabel("toggle pings")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${DRAFT_BUTTON_PREFIX}enable:${draftId}`)
        .setLabel("enable sticky")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`${DRAFT_BUTTON_PREFIX}cancel:${draftId}`)
        .setLabel("cancel")
        .setStyle(ButtonStyle.Danger)
    )
  ];
}

function buildDraftPreviewPayload(draft) {
  const statusEmbed = buildStatusEmbed(draft);
  const payload = {
    components: buildDraftComponents(draft.id),
    allowedMentions: { parse: [], roles: [], users: [], repliedUser: false }
  };

  if (draft.embed) {
    const previewEmbed = new EmbedBuilder().setColor(THEME_COLOR).setDescription(draft.content);
    if (draft.media?.previewUrl) previewEmbed.setImage(draft.media.previewUrl);
    payload.embeds = [
      previewEmbed,
      statusEmbed
    ];
  } else {
    payload.content = draft.content;
    payload.embeds = draft.media?.previewUrl
      ? [new EmbedBuilder().setColor(THEME_COLOR).setImage(draft.media.previewUrl), statusEmbed]
      : [statusEmbed];
  }

  return payload;
}

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(`### sticky unavailable\n-# ${message}`);
}

function buildEditModal(draft) {
  return new ModalBuilder()
    .setCustomId(`${DRAFT_MODAL_PREFIX}${draft.id}`)
    .setTitle("Edit sticky message")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("message")
          .setLabel("Sticky message")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
          .setMaxLength(2000)
          .setValue(draft.content)
      )
    );
}

function getOwnedDraft(interaction, draftId) {
  const draft = ensureDraftStore(interaction.client).get(draftId) || null;
  if (!draft) return null;
  if (draft.ownerId !== interaction.user.id) return null;
  if (draft.guildId !== interaction.guildId) return null;
  if (draft.channelId !== interaction.channelId) return null;
  return draft;
}

async function deletePostedStickyMessage(client, config) {
  if (!config?.messageId || !config?.channelId) return;
  const channel =
    client.channels.cache.get(config.channelId) ||
    (await client.channels.fetch(config.channelId).catch(() => null));
  if (!channel?.messages?.fetch) return;
  const message = await channel.messages.fetch(config.messageId).catch(() => null);
  if (message) await message.delete().catch(() => null);
}

async function disableSticky(interaction, guildStickyMap) {
  const existing = guildStickyMap.get(interaction.channelId) || null;
  if (!existing) {
    await interaction.reply({
      embeds: [buildErrorEmbed("There is no sticky enabled in this channel.")],
      flags: MessageFlags.Ephemeral
    });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const deleted = await deleteStickyMessage(interaction.guildId, interaction.channelId);
  if (!deleted) {
    await interaction.editReply({
      embeds: [buildErrorEmbed("I couldn't remove the saved sticky. Check the database connection.")]
    });
    return;
  }

  await deletePostedStickyMessage(interaction.client, existing);
  guildStickyMap.delete(interaction.channelId);
  await interaction.editReply({ content: `Sticky disabled in ${interaction.channel}.` });
}

async function clearSlashStickies(interaction) {
  if (typeof interaction.client.ensureStickyMessagesLoaded === "function") {
    await interaction.client.ensureStickyMessagesLoaded();
  }

  const guildStickyMap = getGuildStickyMap(interaction.client, interaction.guildId);
  const slashEntries = Array.from(guildStickyMap.values()).filter(
    (config) => String(config?.source || "").toLowerCase() === "slash"
  );

  let cleared = 0;
  let failed = 0;
  for (const config of slashEntries) {
    const deleted = await deleteStickyMessage(interaction.guildId, config.channelId);
    if (!deleted) {
      failed += 1;
      continue;
    }

    await deletePostedStickyMessage(interaction.client, config);
    guildStickyMap.delete(config.channelId);
    cleared += 1;
  }

  return { cleared, failed };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("sticky")
    .setDescription("Create and manage persistent sticky notes.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand((subcommand) =>
      subcommand
        .setName("enable")
        .setDescription("Preview and enable a sticky in this channel.")
        .addStringOption((option) =>
          option
            .setName("message")
            .setDescription("Message to keep at the bottom of this channel")
            .setRequired(true)
            .setMaxLength(2000)
        )
        .addBooleanOption((option) =>
          option
            .setName("ping")
            .setDescription("Allow role mentions in the sticky to send notifications")
            .setRequired(true)
        )
        .addBooleanOption((option) =>
          option
            .setName("embed")
            .setDescription("Display the sticky as an embed instead of a normal message")
            .setRequired(false)
        )
        .addAttachmentOption((option) =>
          option
            .setName("image")
            .setDescription("Optional image or animated GIF to save with the sticky")
            .setRequired(false)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("disable")
        .setDescription("Disable the sticky in this channel.")
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("clear")
        .setDescription("Clear every sticky created with /sticky in this server.")
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (!interaction.channel?.isTextBased?.() || !interaction.channel?.messages) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Use this command in a text channel or thread.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (typeof interaction.client.ensureStickyMessagesLoaded === "function") {
      await interaction.client.ensureStickyMessagesLoaded();
    }

    const subcommand = interaction.options.getSubcommand();
    const guildStickyMap = getGuildStickyMap(interaction.client, interaction.guildId);

    if (subcommand === "disable") {
      await disableSticky(interaction, guildStickyMap);
      return;
    }

    if (subcommand === "clear") {
      const slashCount = Array.from(guildStickyMap.values()).filter(
        (config) => String(config?.source || "").toLowerCase() === "slash"
      ).length;
      if (!slashCount) {
        await interaction.reply({
          content: "There are no `/sticky` notes to clear in this server.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(ERROR_COLOR)
            .setDescription(
              `### clear all /sticky notes?\nThis will disable and remove **${slashCount}** slash-created sticky note${slashCount === 1 ? "" : "s"}. Older \`/stickymessage\` entries will not be touched.`
            )
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`${CLEAR_BUTTON_PREFIX}confirm:${interaction.user.id}`)
              .setLabel("clear all")
              .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
              .setCustomId(`${CLEAR_BUTTON_PREFIX}cancel:${interaction.user.id}`)
              .setLabel("cancel")
              .setStyle(ButtonStyle.Secondary)
          )
        ],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const content = interaction.options.getString("message", true).trim();
    if (!content) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Sticky message content cannot be empty.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const imageAttachment = interaction.options.getAttachment("image");
    if (imageAttachment && !isSupportedImageAttachment(imageAttachment)) {
      await interaction.reply({
        embeds: [buildErrorEmbed("The `image` option must be a PNG, JPG, GIF, WEBP, BMP, or AVIF image.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    let savedImage = null;
    if (imageAttachment) {
      try {
        const downloadedImage = await downloadPersistentImage(imageAttachment, { prefix: "sticky" });
        savedImage = {
          ...serializePersistentImage(downloadedImage),
          previewUrl: imageAttachment.url
        };
      } catch (error) {
        await interaction.editReply({ embeds: [buildErrorEmbed(error?.message || "I couldn't save that image.")] });
        return;
      }
    }

    const draft = {
      id: createDraftId(),
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      ownerId: interaction.user.id,
      content,
      pingRoles: interaction.options.getBoolean("ping", true),
      embed: interaction.options.getBoolean("embed") === true,
      media: savedImage,
      expiresAtMs: Date.now() + DRAFT_TTL_MS
    };
    ensureDraftStore(interaction.client).set(draft.id, draft);

    await interaction.editReply(buildDraftPreviewPayload(draft));
  },

  async handleStickyButton(interaction) {
    const customId = String(interaction.customId || "");

    if (customId.startsWith(CLEAR_BUTTON_PREFIX)) {
      const [, , action, ownerId] = customId.split(":");
      if (!action || ownerId !== interaction.user.id) {
        await interaction.reply({
          embeds: [buildErrorEmbed("Only the person who opened this confirmation can use it.")],
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      if (action === "cancel") {
        await interaction.update({ content: "Sticky clear canceled.", embeds: [], components: [] });
        return true;
      }

      await interaction.deferUpdate();
      const result = await clearSlashStickies(interaction);
      await interaction.editReply({
        content: `Cleared **${result.cleared}** slash-created sticky note${result.cleared === 1 ? "" : "s"}.${
          result.failed ? ` **${result.failed}** could not be removed because their saved records were unavailable.` : ""
        }`,
        embeds: [],
        components: []
      });
      return true;
    }

    if (!customId.startsWith(DRAFT_BUTTON_PREFIX)) return false;
    const [, , action, draftId] = customId.split(":");
    const draft = getOwnedDraft(interaction, draftId);
    if (!draft) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This preview expired or belongs to someone else. Run `/sticky enable` again.")],
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (action === "edit") {
      await interaction.showModal(buildEditModal(draft));
      return true;
    }

    if (action === "embed") {
      draft.embed = !draft.embed;
      draft.expiresAtMs = Date.now() + DRAFT_TTL_MS;
      await interaction.update(buildDraftPreviewPayload(draft));
      return true;
    }

    if (action === "ping") {
      draft.pingRoles = !draft.pingRoles;
      draft.expiresAtMs = Date.now() + DRAFT_TTL_MS;
      await interaction.update(buildDraftPreviewPayload(draft));
      return true;
    }

    if (action === "cancel") {
      ensureDraftStore(interaction.client).delete(draft.id);
      await interaction.update({ content: "Sticky setup canceled.", embeds: [], components: [] });
      return true;
    }

    if (action !== "enable") return false;

    await interaction.deferUpdate();
    const guildStickyMap = getGuildStickyMap(interaction.client, draft.guildId);
    const existing = guildStickyMap.get(draft.channelId) || null;
    const nextConfig = {
      guildId: draft.guildId,
      channelId: draft.channelId,
      content: draft.content,
      mode: draft.embed ? "embed" : "raw",
      pingRoles: draft.pingRoles,
      source: "slash",
      createdByUserId: draft.ownerId,
      messageId: existing?.messageId || null,
      buttons: Array.isArray(existing?.buttons) ? existing.buttons : [],
      media: draft.media
        ? {
            filename: draft.media.filename,
            contentType: draft.media.contentType,
            data: draft.media.data
          }
        : null
    };

    const saved = await upsertStickyMessage(nextConfig);
    if (!saved) {
      await interaction.editReply({
        content: "",
        embeds: [buildErrorEmbed("I couldn't save this sticky. Check the database connection and try again.")],
        components: buildDraftComponents(draft.id)
      });
      return true;
    }

    guildStickyMap.set(draft.channelId, nextConfig);
    const channel =
      interaction.client.channels.cache.get(draft.channelId) ||
      (await interaction.client.channels.fetch(draft.channelId).catch(() => null));
    if (channel && typeof interaction.client.refreshStickyMessageForChannel === "function") {
      await interaction.client.refreshStickyMessageForChannel(channel);
    }

    ensureDraftStore(interaction.client).delete(draft.id);
    await interaction.editReply({
      content: `Sticky enabled in <#${draft.channelId}>. It is saved and will continue working after restarts.`,
      embeds: [],
      components: [],
      allowedMentions: { parse: [], roles: [], users: [], repliedUser: false }
    });
    return true;
  },

  async handleStickyModal(interaction) {
    const customId = String(interaction.customId || "");
    if (!customId.startsWith(DRAFT_MODAL_PREFIX)) return false;

    const draftId = customId.slice(DRAFT_MODAL_PREFIX.length);
    const draft = getOwnedDraft(interaction, draftId);
    if (!draft) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This preview expired. Run `/sticky enable` again.")],
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const content = interaction.fields.getTextInputValue("message").trim();
    if (!content) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Sticky message content cannot be empty.")],
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    draft.content = content;
    draft.expiresAtMs = Date.now() + DRAFT_TTL_MS;
    if (interaction.isFromMessage()) {
      await interaction.update(buildDraftPreviewPayload(draft));
    } else {
      await interaction.reply({
        ...buildDraftPreviewPayload(draft),
        flags: MessageFlags.Ephemeral
      });
    }
    return true;
  }
};
