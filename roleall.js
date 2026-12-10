const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  RoleSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");

const ROLEALL_CUSTOM_ID = "roleall:pick";
const ROLEALL_CONFIRM_ID = "roleall:confirm";
const ROLEALL_CANCEL_ID = "roleall:cancel";

const BAR_WIDTH = 18;
const PENDING_MS = 15 * 60 * 1000;

/** Pending lives on `client.roleallPending` — keyed by the ephemeral message id (not guild+user). */
function getPending(client) {
  if (!client.roleallPending) client.roleallPending = new Map();
  return client.roleallPending;
}

function renderBar(pct) {
  const p = Math.min(100, Math.max(0, pct));
  const filled = Math.round((p / 100) * BAR_WIDTH);
  return `${"█".repeat(filled)}${"░".repeat(BAR_WIDTH - filled)}`;
}

function buildProgressEmbed({
  guild,
  guildIcon,
  stage,
  done,
  total,
  ok,
  fail,
  roleNames
}) {
  let pct;
  if (stage === "prep") pct = 0;
  else if (total === 0) pct = stage === "done" ? 100 : 0;
  else pct = Math.min(100, Math.floor((done / total) * 100));

  const bar = renderBar(pct);
  let title = PLAIN_TEXT_COPY.commands.roleAll.titles.applying;
  if (stage === "prep") title = PLAIN_TEXT_COPY.commands.roleAll.titles.preparing;
  if (stage === "done") title = PLAIN_TEXT_COPY.commands.roleAll.titles.complete;
  const roleSummary = `${roleNames.slice(0, 8).join(", ")}${
    roleNames.length > 8 ? ` (+${roleNames.length - 8} more)` : ""
  }`;
  const desc = EMBED_COPY.commands.roleAll.progress({
    title,
    bar,
    pct,
    done,
    total,
    ok,
    fail,
    roleSummary
  });

  const embed = new EmbedBuilder()
    .setColor(stage === "done" ? 0xffedfa : 0xffedfa)
    .setDescription(desc)
    .setFooter({ text: EMBED_COPY.shared.footers.roleAll.progress });
  if (guildIcon) embed.setThumbnail(guildIcon);
  if (guild?.name) embed.setAuthor({ name: guild.name, iconURL: guildIcon ?? undefined });
  return embed;
}

function filterAssignableRoles(guild, me, roles) {
  const out = [];
  for (const role of roles) {
    if (role.id === guild.id) continue;
    if (role.managed) continue;
    if (me.roles.highest.position <= role.position) continue;
    out.push(role);
  }
  return out;
}

async function getSelfMember(guild) {
  const freshMe = await guild.members.fetchMe().catch(() => null);
  return freshMe ?? guild.members.me ?? null;
}

async function resolveSelectedRoles(interaction, guild) {
  await guild.roles.fetch().catch(() => null);

  const selected = [];
  for (const roleId of interaction.values ?? []) {
    const role = guild.roles.cache.get(roleId) ?? interaction.roles?.get(roleId) ?? null;
    if (role) selected.push(role);
  }

  if (selected.length > 0) return selected;
  if (interaction.roles?.size) return [...interaction.roles.values()];
  return [];
}

async function runMassAutorole(interaction, roleIds, roleNames) {
  const guild = interaction.guild;
  const guildIcon = guild.iconURL({ extension: "png", size: 256 });
  const reason = `mass autorole by ${interaction.user.tag}`;

  const lastEdit = { t: 0 };

  const paint = async (stage, total, done, ok, fail, force = false) => {
    const now = Date.now();
    if (
      !force &&
      stage === "running" &&
      now - lastEdit.t < 1500 &&
      done > 0 &&
      done < total
    ) {
      return;
    }
    lastEdit.t = now;
    const embed = buildProgressEmbed({
      guild,
      guildIcon,
      stage,
      done,
      total,
      ok,
      fail,
      roleNames
    });
    await interaction.editReply({ embeds: [embed], components: [] }).catch(() => null);
  };

  let done = 0;
  let ok = 0;
  let fail = 0;

  await paint("prep", 0, 0, 0, 0, true);

  await guild.members.fetch().catch(() => null);

  const members = guild.members.cache.filter((m) => !m.user.bot);
  const total = members.size;

  if (total === 0) {
    await paint("done", 0, 0, 0, 0, true);
    return;
  }

  const step = Math.max(1, Math.floor(total / 25));

  for (const member of members.values()) {
    const missing = roleIds.filter((id) => !member.roles.cache.has(id));
    if (missing.length === 0) {
      done++;
      ok++;
    } else {
      try {
        await member.roles.add(missing, reason);
        ok++;
      } catch {
        fail++;
      }
      done++;
    }

    const pctNow = total > 0 ? Math.floor((done / total) * 100) : 0;
    const pctPrev = total > 0 && done > 1 ? Math.floor(((done - 1) / total) * 100) : -1;
    const shouldPaint =
      done === 1 ||
      done === total ||
      done % step === 0 ||
      pctNow !== pctPrev;

    if (shouldPaint) await paint("running", total, done, ok, fail, false);
  }

  await paint("done", total, done, ok, fail, true);
}

module.exports = {
  ROLEALL_CUSTOM_ID,
  ROLEALL_CONFIRM_ID,
  ROLEALL_CANCEL_ID,

  data: new SlashCommandBuilder()
    .setName(COMMAND_META.roleAll.name)
    .setDescription(COMMAND_META.roleAll.description),

  async execute(interaction) {
    const guild = interaction.guild;
    if (!guild) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.roleAll.inGuildOnly,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const me = await getSelfMember(guild);
    if (!me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.roleAll.missingManageRoles,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await guild.roles.fetch().catch(() => null);

    const guildIcon = guild.iconURL({ extension: "png", size: 256 });
    const intro = new EmbedBuilder()
      .setColor(0xffedfa)
      .setDescription(EMBED_COPY.commands.roleAll.intro())
      .setFooter({ text: EMBED_COPY.shared.footers.roleAll.intro });
    if (guildIcon) intro.setThumbnail(guildIcon);
    intro.setAuthor({ name: guild.name, iconURL: guildIcon ?? undefined });

    const row = new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder()
        .setCustomId(ROLEALL_CUSTOM_ID)
        .setPlaceholder(PLAIN_TEXT_COPY.commands.roleAll.placeholder)
        .setMinValues(1)
        .setMaxValues(25)
    );

    await interaction.reply({
      embeds: [intro],
      components: [row],
      flags: MessageFlags.Ephemeral
    });
  },

  async handleRoleSelect(interaction, client) {
    const guild = interaction.guild;
    if (!guild) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.roleAll.onlyInServer,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const me = await getSelfMember(guild);
    if (!me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.roleAll.missingManageRoles,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const selectedRoles = await resolveSelectedRoles(interaction, guild);
    const validRoles = filterAssignableRoles(guild, me, selectedRoles);

    if (validRoles.length === 0) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.roleAll.noAssignableRoles,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const roleIds = validRoles.map((r) => r.id);
    const roleNames = validRoles.map((r) => r.name);
    const messageId = interaction.message.id;

    getPending(client).set(messageId, {
      roleIds,
      roleNames,
      expiresAt: Date.now() + PENDING_MS,
      ownerId: interaction.user.id
    });

    const guildIcon = guild.iconURL({ extension: "png", size: 256 });
    const preview = new EmbedBuilder()
      .setColor(0xffedfa)
      .setDescription(
        EMBED_COPY.commands.roleAll.preview(roleNames.map((n) => `\`${n}\``).join(", "))
      )
      .setFooter({ text: EMBED_COPY.shared.footers.roleAll.preview });
    if (guildIcon) preview.setThumbnail(guildIcon);
    preview.setAuthor({ name: guild.name, iconURL: guildIcon ?? undefined });

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(ROLEALL_CONFIRM_ID)
        .setLabel(PLAIN_TEXT_COPY.commands.roleAll.buttons.confirm)
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(ROLEALL_CANCEL_ID)
        .setLabel(PLAIN_TEXT_COPY.commands.roleAll.buttons.cancel)
        .setStyle(ButtonStyle.Secondary)
    );

    await interaction.update({
      embeds: [preview],
      components: [buttons]
    });
  },

  async handleConfirm(interaction, client) {
    const guild = interaction.guild;
    if (!guild) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.roleAll.missingGuild,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const store = getPending(client);
    const data = store.get(interaction.message.id);

    if (
      !data ||
      Date.now() > data.expiresAt ||
      data.ownerId !== interaction.user.id
    ) {
      await interaction.reply({
        content: PLAIN_TEXT_COPY.commands.roleAll.expiredConfirm,
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    store.delete(interaction.message.id);
    await interaction.deferUpdate();
    await runMassAutorole(interaction, data.roleIds, data.roleNames);
  },

  async handleCancel(interaction, client) {
    getPending(client).delete(interaction.message.id);

    const cancelEmbed = new EmbedBuilder()
      .setColor(0xffedfa)
      .setDescription(EMBED_COPY.commands.roleAll.cancelled())
      .setFooter({ text: EMBED_COPY.shared.footers.roleAll.cancel });

    await interaction.update({
      embeds: [cancelEmbed],
      components: []
    });
  }
};
