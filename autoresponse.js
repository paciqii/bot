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
  ChannelType,
  MessageFlags,
  PermissionFlagsBits
} = require("discord.js");
const {
  upsertAutoResponse,
  deleteAutoResponse,
  deleteAutoResponsesByGuild
} = require("../services/stateStore");
const {
  downloadPersistentImage,
  isSupportedImageAttachment,
  serializePersistentImage
} = require("../utils/persistentImage");
const { normalizeMatchMode } = require("../utils/autoResponder");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const DRAFT_TTL_MS = 15 * 60 * 1000;
const DRAFT_BUTTON_PREFIX = "autoresponder:draft:";
const DRAFT_MODAL_PREFIX = "autoresponder:edit_modal:";
const CLEAR_BUTTON_PREFIX = "autoresponder:clear:";

function createDraftId() {
  return crypto.randomBytes(9).toString("base64url");
}

function ensureDraftStore(client) {
  if (!(client.autoResponseDrafts instanceof Map)) client.autoResponseDrafts = new Map();
  const now = Date.now();
  for (const [draftId, draft] of client.autoResponseDrafts) {
    if (Number(draft?.expiresAtMs || 0) <= now) client.autoResponseDrafts.delete(draftId);
  }
  return client.autoResponseDrafts;
}

function getGuildRuleMap(client, guildId) {
  if (!(client.autoResponses instanceof Map)) client.autoResponses = new Map();
  if (!client.autoResponses.has(guildId)) client.autoResponses.set(guildId, new Map());
  return client.autoResponses.get(guildId);
}

function getOwnedDraft(interaction, draftId) {
  const draft = ensureDraftStore(interaction.client).get(draftId) || null;
  if (!draft) return null;
  if (draft.ownerId !== interaction.user.id || draft.guildId !== interaction.guildId) return null;
  return draft;
}

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(`### autoresponder unavailable\n-# ${message}`);
}

function formatMatchMode(matchMode) {
  return normalizeMatchMode(matchMode).replaceAll("_", " ");
}

function formatRoleRestriction(draft) {
  const lines = [];
  if (draft.requiredRoleId) lines.push(`requires <@&${draft.requiredRoleId}>`);
  if (draft.ignoredRoleId) lines.push(`ignores <@&${draft.ignoredRoleId}>`);
  return lines.length ? lines.join(" • ") : "none";
}

function buildStatusEmbed(draft) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      [
        "### autoresponder preview",
        `-# trigger: **${draft.trigger}**`,
        `-# response: **${draft.response ? "set" : "not set — press edit response"}**`,
        `-# match: **${formatMatchMode(draft.matchMode)}** • format: **${draft.embed ? "embed" : "normal message"}**`,
        `-# mentions: **${draft.suppressMentions ? "suppressed" : "allowed"}** • silent: **${draft.silent ? "on" : "off"}**`,
        `-# reply to message: **${draft.replyToMessage ? "on" : "off"}** • ignore bots: **${draft.ignoreBots ? "on" : "off"}**`,
        `-# delete trigger: **${draft.deleteTrigger ? "on" : "off"}** • delete reply: **${draft.deleteReplySeconds ? `${draft.deleteReplySeconds}s` : "off"}**`,
        `-# channel: ${draft.channelId ? `<#${draft.channelId}> only` : "all channels"} • cooldown: **${draft.cooldownSeconds ? `${draft.cooldownSeconds}s per user` : "off"}**`,
        `-# roles: ${formatRoleRestriction(draft)}`,
        `-# image / GIF: **${draft.media ? "attached" : "none"}** • link button: **${draft.button ? "attached" : "none"}**`,
        "",
        "Edit or toggle the settings below, then press **enable autoresponder**."
      ].join("\n")
    );
}

function toggleButton(customId, label, enabled) {
  return new ButtonBuilder()
    .setCustomId(customId)
    .setLabel(label)
    .setStyle(enabled ? ButtonStyle.Primary : ButtonStyle.Secondary);
}

function buildDraftComponents(draft) {
  const id = draft.id;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${DRAFT_BUTTON_PREFIX}edit:${id}`)
        .setLabel("edit response")
        .setStyle(ButtonStyle.Secondary),
      toggleButton(`${DRAFT_BUTTON_PREFIX}embed:${id}`, "embed", draft.embed),
      toggleButton(`${DRAFT_BUTTON_PREFIX}mentions:${id}`, "suppress mentions", draft.suppressMentions),
      new ButtonBuilder()
        .setCustomId(`${DRAFT_BUTTON_PREFIX}enable:${id}`)
        .setLabel("enable autoresponder")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`${DRAFT_BUTTON_PREFIX}cancel:${id}`)
        .setLabel("cancel")
        .setStyle(ButtonStyle.Danger)
    ),
    new ActionRowBuilder().addComponents(
      toggleButton(`${DRAFT_BUTTON_PREFIX}reply:${id}`, "reply to message", draft.replyToMessage),
      toggleButton(`${DRAFT_BUTTON_PREFIX}silent:${id}`, "silent", draft.silent),
      toggleButton(`${DRAFT_BUTTON_PREFIX}bots:${id}`, "ignore bots", draft.ignoreBots),
      toggleButton(`${DRAFT_BUTTON_PREFIX}delete:${id}`, "delete trigger", draft.deleteTrigger)
    )
  ];
}

function buildDraftPreviewPayload(draft) {
  const statusEmbed = buildStatusEmbed(draft);
  const payload = {
    components: buildDraftComponents(draft),
    allowedMentions: { parse: [], roles: [], users: [], repliedUser: false }
  };

  if (draft.embed) {
    const responseEmbed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(draft.response || "*no response set yet — press **edit response***");
    if (draft.media?.previewUrl) responseEmbed.setImage(draft.media.previewUrl);
    payload.embeds = [responseEmbed, statusEmbed];
  } else {
    payload.content = draft.response || "*no response set yet — press **edit response***";
    payload.embeds = draft.media?.previewUrl
      ? [new EmbedBuilder().setColor(THEME_COLOR).setImage(draft.media.previewUrl), statusEmbed]
      : [statusEmbed];
  }
  return payload;
}

function buildEditModal(draft) {
  const responseInput = new TextInputBuilder()
    .setCustomId("response")
    .setLabel("Bot response")
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true)
    .setMaxLength(2000);
  if (draft.response) responseInput.setValue(draft.response);

  return new ModalBuilder()
    .setCustomId(`${DRAFT_MODAL_PREFIX}${draft.id}`)
    .setTitle("Edit autoresponder reply")
    .addComponents(
      new ActionRowBuilder().addComponents(
        responseInput
      )
    );
}

function cloneRuleIntoDraft(rule, interaction) {
  return {
    ...rule,
    id: createDraftId(),
    guildId: interaction.guildId,
    ownerId: interaction.user.id,
    expiresAtMs: Date.now() + DRAFT_TTL_MS
  };
}

function buildRuleSummary(rule) {
  return [
    `**trigger:** ${rule.trigger}`,
    `**response:** ${String(rule.response || "").slice(0, 1000)}`,
    `**match:** ${formatMatchMode(rule.matchMode)}`,
    `**format:** ${rule.embed ? "embed" : "normal message"}`,
    `**mentions:** ${rule.suppressMentions ? "suppressed" : "allowed"}`,
    `**silent:** ${rule.silent ? "on" : "off"}`,
    `**reply to message:** ${rule.replyToMessage ? "on" : "off"}`,
    `**ignore bots:** ${rule.ignoreBots ? "on" : "off"}`,
    `**delete trigger:** ${rule.deleteTrigger ? "on" : "off"}`,
    `**channel:** ${rule.channelId ? `<#${rule.channelId}>` : "all channels"}`
  ].join("\n");
}

function buildCommand() {
  return new SlashCommandBuilder()
    .setName("autoresponder")
    .setDescription("Create and manage saved automatic responses.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand((subcommand) =>
      subcommand
        .setName("enable")
        .setDescription("Preview and enable an autoresponder.")
        .addStringOption((option) =>
          option.setName("trigger").setDescription("Word or phrase that activates the reply").setRequired(true).setMaxLength(250)
        )
        .addStringOption((option) =>
          option
            .setName("response")
            .setDescription("Optional starting response; you can add it in the preview")
            .setRequired(false)
            .setMaxLength(2000)
        )
        .addStringOption((option) =>
          option
            .setName("match_mode")
            .setDescription("How the trigger should match a message")
            .addChoices(
              { name: "contains", value: "contains" },
              { name: "exact message", value: "exact" },
              { name: "starts with", value: "starts_with" },
              { name: "ends with", value: "ends_with" }
            )
        )
        .addAttachmentOption((option) => option.setName("image").setDescription("Optional saved image or animated GIF"))
        .addChannelOption((option) =>
          option
            .setName("channel")
            .setDescription("Optional channel restriction")
            .addChannelTypes(
              ChannelType.GuildText,
              ChannelType.GuildAnnouncement,
              ChannelType.PublicThread,
              ChannelType.PrivateThread,
              ChannelType.AnnouncementThread
            )
        )
        .addRoleOption((option) => option.setName("required_role").setDescription("Only members with this role can trigger it"))
        .addRoleOption((option) => option.setName("ignored_role").setDescription("Members with this role will be ignored"))
        .addIntegerOption((option) =>
          option.setName("cooldown").setDescription("Per-user cooldown in seconds").setMinValue(0).setMaxValue(86400)
        )
        .addIntegerOption((option) =>
          option.setName("delete_reply_after").setDescription("Delete the bot reply after this many seconds").setMinValue(0).setMaxValue(604800)
        )
        .addBooleanOption((option) => option.setName("embed").setDescription("Send the response as an embed"))
        .addBooleanOption((option) =>
          option.setName("suppress_mentions").setDescription("Prevent the response from pinging users and roles")
        )
        .addBooleanOption((option) => option.setName("silent").setDescription("Send without a Discord push notification"))
        .addBooleanOption((option) =>
          option.setName("reply_to_message").setDescription("Reply directly to the triggering message")
        )
        .addBooleanOption((option) => option.setName("ignore_bots").setDescription("Do not respond to messages sent by bots"))
        .addBooleanOption((option) =>
          option.setName("delete_trigger").setDescription("Delete the message that activated the response")
        )
        .addStringOption((option) =>
          option.setName("trigger_reaction").setDescription("Optional emoji added to the trigger").setMaxLength(100)
        )
        .addStringOption((option) =>
          option.setName("reply_reaction").setDescription("Optional emoji added to the bot reply").setMaxLength(100)
        )
        .addStringOption((option) => option.setName("button_label").setDescription("Optional link button label").setMaxLength(80))
        .addStringOption((option) =>
          option.setName("button_url").setDescription("Optional full URL for the link button").setMaxLength(512)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("edit")
        .setDescription("Open an existing autoresponder in the preview editor.")
        .addStringOption((option) =>
          option.setName("trigger").setDescription("Exact saved trigger to edit").setRequired(true).setMaxLength(250)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("disable")
        .setDescription("Disable and remove one autoresponder.")
        .addStringOption((option) =>
          option.setName("trigger").setDescription("Exact saved trigger to remove").setRequired(true).setMaxLength(250)
        )
    )
    .addSubcommand((subcommand) => subcommand.setName("list").setDescription("List every saved autoresponder."))
    .addSubcommand((subcommand) =>
      subcommand
        .setName("show")
        .setDescription("Show the settings for one autoresponder.")
        .addStringOption((option) =>
          option.setName("trigger").setDescription("Exact saved trigger to view").setRequired(true).setMaxLength(250)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand.setName("guide").setDescription("Show the supported placeholders and response tools.")
    )
    .addSubcommand((subcommand) => subcommand.setName("clear").setDescription("Delete every autoresponder in this server."));
}

module.exports = {
  data: buildCommand(),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({ embeds: [buildErrorEmbed("This command only works in a server.")], flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (typeof interaction.client.ensureAutoResponsesLoaded === "function") {
      await interaction.client.ensureAutoResponsesLoaded();
    }

    const subcommand = interaction.options.getSubcommand();
    const guildMap = getGuildRuleMap(interaction.client, interaction.guildId);

    if (subcommand === "guide") {
      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(THEME_COLOR)
            .setDescription(
              [
                "### autoresponder guide",
                "**message placeholders**",
                "`{user}` `{user_name}` `{user_id}` `{user_avatar}`",
                "`{message}` `{message_link}` `{message_id}` `{newline}`",
                "",
                "**server placeholders**",
                "`{server}` `{server_id}` `{server_icon}` `{member_count}`",
                "`{channel}` `{channel_name}` `{channel_id}`",
                "",
                "**arguments + random responses**",
                "`[$1]` = first word after the trigger • `[$1+]` = everything after it",
                "`{choose:pink|blue|white}` • `{range:1-10}`",
                "",
                "Use `/autoresponder enable` for images/GIFs, embeds, reactions, link buttons, match modes, cooldowns, channel/role limits, silent replies, mention suppression, bot filtering, and automatic deletion."
              ].join("\n")
            )
        ]
      });
      return;
    }

    if (subcommand === "list") {
      const rules = Array.from(guildMap.values());
      if (!rules.length) {
        await interaction.editReply({ content: "No autoresponders are enabled in this server." });
        return;
      }
      const lines = rules.slice(0, 50).map(
        (rule, index) => `${index + 1}. **${rule.trigger}** — ${formatMatchMode(rule.matchMode)}${rule.channelId ? ` in <#${rule.channelId}>` : ""}`
      );
      if (rules.length > 50) lines.push(`…and ${rules.length - 50} more.`);
      await interaction.editReply({
        embeds: [new EmbedBuilder().setColor(THEME_COLOR).setDescription(`### saved autoresponders\n${lines.join("\n")}`)]
      });
      return;
    }

    if (subcommand === "clear") {
      if (!guildMap.size) {
        await interaction.editReply({ content: "There are no autoresponders to clear." });
        return;
      }
      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(ERROR_COLOR)
            .setDescription(`### clear all autoresponders?\nThis will permanently remove **${guildMap.size}** saved rule${guildMap.size === 1 ? "" : "s"}.`)
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`${CLEAR_BUTTON_PREFIX}confirm:${interaction.user.id}`).setLabel("clear all").setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId(`${CLEAR_BUTTON_PREFIX}cancel:${interaction.user.id}`).setLabel("cancel").setStyle(ButtonStyle.Secondary)
          )
        ]
      });
      return;
    }

    if (["show", "edit", "disable"].includes(subcommand)) {
      const trigger = interaction.options.getString("trigger", true).trim();
      const triggerLower = trigger.toLowerCase();
      const rule = guildMap.get(triggerLower) || null;
      if (!rule) {
        await interaction.editReply({ embeds: [buildErrorEmbed("No saved autoresponder uses that exact trigger.")] });
        return;
      }
      if (subcommand === "show") {
        await interaction.editReply({ embeds: [new EmbedBuilder().setColor(THEME_COLOR).setDescription(buildRuleSummary(rule))] });
        return;
      }
      if (subcommand === "disable") {
        const deleted = await deleteAutoResponse(interaction.guildId, trigger);
        if (!deleted) {
          await interaction.editReply({ embeds: [buildErrorEmbed("I couldn't remove that saved rule from the database.")] });
          return;
        }
        guildMap.delete(triggerLower);
        await interaction.editReply({ content: `Autoresponder **${rule.trigger}** was disabled and removed.` });
        return;
      }

      const draft = cloneRuleIntoDraft(rule, interaction);
      ensureDraftStore(interaction.client).set(draft.id, draft);
      await interaction.editReply(buildDraftPreviewPayload(draft));
      return;
    }

    const trigger = interaction.options.getString("trigger", true).trim();
    const response = String(interaction.options.getString("response") || "").trim();
    if (!trigger) {
      await interaction.editReply({ embeds: [buildErrorEmbed("A trigger is required.")] });
      return;
    }

    const buttonLabel = String(interaction.options.getString("button_label") || "").trim();
    const buttonUrl = String(interaction.options.getString("button_url") || "").trim();
    if (Boolean(buttonLabel) !== Boolean(buttonUrl)) {
      await interaction.editReply({ embeds: [buildErrorEmbed("Use both `button_label` and `button_url`, or leave both empty.")] });
      return;
    }
    if (buttonUrl && !/^https?:\/\//i.test(buttonUrl)) {
      await interaction.editReply({ embeds: [buildErrorEmbed("`button_url` must be a full `http://` or `https://` link.")] });
      return;
    }

    const imageAttachment = interaction.options.getAttachment("image");
    if (imageAttachment && !isSupportedImageAttachment(imageAttachment)) {
      await interaction.editReply({ embeds: [buildErrorEmbed("The image must be a PNG, JPG, GIF, WEBP, BMP, or AVIF file.")] });
      return;
    }

    let media = null;
    if (imageAttachment) {
      try {
        const downloaded = await downloadPersistentImage(imageAttachment, { prefix: "autoresponder" });
        media = { ...serializePersistentImage(downloaded), previewUrl: imageAttachment.url };
      } catch (error) {
        await interaction.editReply({ embeds: [buildErrorEmbed(error?.message || "I couldn't save that image.")] });
        return;
      }
    }

    const draft = {
      id: createDraftId(),
      guildId: interaction.guildId,
      ownerId: interaction.user.id,
      trigger,
      triggerLower: trigger.toLowerCase(),
      response,
      matchMode: normalizeMatchMode(interaction.options.getString("match_mode")),
      embed: interaction.options.getBoolean("embed") === true,
      suppressMentions: interaction.options.getBoolean("suppress_mentions") !== false,
      silent: interaction.options.getBoolean("silent") === true,
      replyToMessage: interaction.options.getBoolean("reply_to_message") === true,
      ignoreBots: interaction.options.getBoolean("ignore_bots") !== false,
      deleteTrigger: interaction.options.getBoolean("delete_trigger") === true,
      deleteReplySeconds: interaction.options.getInteger("delete_reply_after") || 0,
      cooldownSeconds: interaction.options.getInteger("cooldown") || 0,
      channelId: interaction.options.getChannel("channel")?.id || null,
      requiredRoleId: interaction.options.getRole("required_role")?.id || null,
      ignoredRoleId: interaction.options.getRole("ignored_role")?.id || null,
      triggerReaction: String(interaction.options.getString("trigger_reaction") || "").trim() || null,
      replyReaction: String(interaction.options.getString("reply_reaction") || "").trim() || null,
      button: buttonLabel && buttonUrl ? { label: buttonLabel, url: buttonUrl } : null,
      media,
      source: "slash",
      createdByUserId: interaction.user.id,
      expiresAtMs: Date.now() + DRAFT_TTL_MS
    };
    ensureDraftStore(interaction.client).set(draft.id, draft);
    await interaction.editReply(buildDraftPreviewPayload(draft));
  },

  async handleAutoResponderButton(interaction) {
    const customId = String(interaction.customId || "");
    if (customId.startsWith(CLEAR_BUTTON_PREFIX)) {
      const [, , action, ownerId] = customId.split(":");
      if (ownerId !== interaction.user.id) {
        await interaction.reply({ embeds: [buildErrorEmbed("Only the person who opened this confirmation can use it.")], flags: MessageFlags.Ephemeral });
        return true;
      }
      if (action === "cancel") {
        await interaction.update({ content: "Autoresponder clear canceled.", embeds: [], components: [] });
        return true;
      }
      await interaction.deferUpdate();
      const deletedCount = await deleteAutoResponsesByGuild(interaction.guildId);
      if (deletedCount === null) {
        await interaction.editReply({ content: "", embeds: [buildErrorEmbed("I couldn't clear the database records.")], components: [] });
        return true;
      }
      getGuildRuleMap(interaction.client, interaction.guildId).clear();
      await interaction.editReply({ content: `Cleared **${deletedCount}** saved autoresponder${deletedCount === 1 ? "" : "s"}.`, embeds: [], components: [] });
      return true;
    }

    if (!customId.startsWith(DRAFT_BUTTON_PREFIX)) return false;
    const [, , action, draftId] = customId.split(":");
    const draft = getOwnedDraft(interaction, draftId);
    if (!draft) {
      await interaction.reply({ embeds: [buildErrorEmbed("This preview expired or belongs to someone else. Run `/autoresponder enable` again.")], flags: MessageFlags.Ephemeral });
      return true;
    }
    if (action === "edit") {
      await interaction.showModal(buildEditModal(draft));
      return true;
    }
    if (action === "cancel") {
      ensureDraftStore(interaction.client).delete(draft.id);
      await interaction.update({ content: "Autoresponder setup canceled.", embeds: [], components: [] });
      return true;
    }

    const toggleProperties = {
      embed: "embed",
      mentions: "suppressMentions",
      reply: "replyToMessage",
      silent: "silent",
      bots: "ignoreBots",
      delete: "deleteTrigger"
    };
    if (toggleProperties[action]) {
      const property = toggleProperties[action];
      draft[property] = !draft[property];
      draft.expiresAtMs = Date.now() + DRAFT_TTL_MS;
      await interaction.update(buildDraftPreviewPayload(draft));
      return true;
    }
    if (action !== "enable") return false;

    if (!String(draft.response || "").trim()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Press **edit response** and add the bot's response before enabling this rule.")],
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    await interaction.deferUpdate();
    const saved = await upsertAutoResponse(draft.guildId, draft);
    if (!saved) {
      await interaction.editReply({ content: "", embeds: [buildErrorEmbed("I couldn't save this autoresponder to the database.")], components: buildDraftComponents(draft) });
      return true;
    }
    getGuildRuleMap(interaction.client, draft.guildId).set(saved.triggerLower, saved);
    ensureDraftStore(interaction.client).delete(draft.id);
    await interaction.editReply({
      content: `Autoresponder **${saved.trigger}** is enabled and saved across restarts.`,
      embeds: [],
      components: [],
      allowedMentions: { parse: [], roles: [], users: [], repliedUser: false }
    });
    return true;
  },

  async handleAutoResponderModal(interaction) {
    const customId = String(interaction.customId || "");
    if (!customId.startsWith(DRAFT_MODAL_PREFIX)) return false;
    const draft = getOwnedDraft(interaction, customId.slice(DRAFT_MODAL_PREFIX.length));
    if (!draft) {
      await interaction.reply({ embeds: [buildErrorEmbed("This preview expired. Run `/autoresponder enable` again.")], flags: MessageFlags.Ephemeral });
      return true;
    }

    const response = interaction.fields.getTextInputValue("response").trim();
    if (!response) {
      await interaction.reply({ embeds: [buildErrorEmbed("The response cannot be empty.")], flags: MessageFlags.Ephemeral });
      return true;
    }
    draft.response = response;
    draft.expiresAtMs = Date.now() + DRAFT_TTL_MS;
    if (interaction.isFromMessage()) {
      await interaction.update(buildDraftPreviewPayload(draft));
    } else {
      await interaction.reply({ ...buildDraftPreviewPayload(draft), flags: MessageFlags.Ephemeral });
    }
    return true;
  }
};
