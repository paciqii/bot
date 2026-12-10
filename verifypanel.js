const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  PermissionFlagsBits
} = require("discord.js");
const { EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { memberHasAdminRole } = require("../utils/adminRole");
const { SERVER_CONFIG } = require("../config/server");

const THEME_COLOR = 0xffedfa;
const VERIFY_BUTTON_ID = "verifypanel:verify";
const TOS_CHANNEL_ID = SERVER_CONFIG.channels.tos;
const VERIFY_REACTION_CHANNEL_ID = SERVER_CONFIG.channels.verifyReaction;
const VERIFY_REACTION_MESSAGE_ID = SERVER_CONFIG.messages.verifyReaction;
const VERIFY_REACTION_EMOJI_ID = "1570317847765319690";
const VERIFY_ROLE_IDS = SERVER_CONFIG.roles.verify;
const VERIFY_ROLE_ID = VERIFY_ROLE_IDS[0] || "";

async function grantVerificationRoles(guild, userId, reason) {
  const member = await guild?.members?.fetch(userId).catch(() => null);
  if (!member) return { ok: false, reason: "missing_member", member: null, roles: [] };

  const roles = [];
  for (const roleId of VERIFY_ROLE_IDS) {
    const role = guild.roles.cache.get(roleId) || (await guild.roles.fetch(roleId).catch(() => null));
    if (!role) return { ok: false, reason: "missing_role", member, roles };
    roles.push(role);
  }

  const missingRoleIds = VERIFY_ROLE_IDS.filter((roleId) => !member.roles.cache.has(roleId));
  if (!missingRoleIds.length) return { ok: true, alreadyVerified: true, member, roles };

  try {
    await member.roles.add(missingRoleIds, reason);
    return { ok: true, alreadyVerified: false, member, roles };
  } catch (error) {
    return { ok: false, reason: "assign_failed", error, member, roles };
  }
}

async function handleVerifyReaction(reaction, user) {
  if (!reaction || !user || user.bot) return false;

  if (reaction.partial) {
    const fetchedReaction = await reaction.fetch().catch(() => null);
    if (!fetchedReaction) return false;
  }

  if (reaction.message?.id !== VERIFY_REACTION_MESSAGE_ID) return false;
  if (String(reaction.emoji?.id || "") !== VERIFY_REACTION_EMOJI_ID) return false;

  const guild = reaction.message?.guild;
  if (!guild) return false;

  const result = await grantVerificationRoles(
    guild,
    user.id,
    `Self-verified with reaction ${VERIFY_REACTION_EMOJI_ID}`
  );
  if (!result.ok) {
    console.warn(
      `[VerifyReaction] Could not grant both verification roles to ${user.id}:`,
      result.error?.message || result.reason
    );
  }

  // Intentionally do not remove the user's reaction or roles when they unreact.
  return true;
}

async function handleVerifyReactionRemove(reaction, user) {
  if (!reaction || !user || user.bot) return false;

  if (reaction.partial) {
    const fetchedReaction = await reaction.fetch().catch(() => null);
    if (!fetchedReaction) return false;
  }

  if (reaction.message?.id !== VERIFY_REACTION_MESSAGE_ID) return false;
  if (String(reaction.emoji?.id || "") !== VERIFY_REACTION_EMOJI_ID) return false;

  const guild = reaction.message?.guild;
  if (!guild) return false;

  const member = await guild.members.fetch(user.id).catch(() => null);
  if (!member) return true;

  const isAdministrator =
    guild.ownerId === user.id ||
    memberHasAdminRole(member) ||
    member.permissions?.has?.(PermissionFlagsBits.Administrator) === true;
  if (!isAdministrator) return true;

  const verificationRoleIds = VERIFY_ROLE_IDS.filter((roleId) => member.roles.cache.has(roleId));
  if (!verificationRoleIds.length) return true;

  await member.roles.remove(
    verificationRoleIds,
    `Administrator verification reaction test reset for ${user.id}`
  );
  return true;
}

async function synchronizeExistingVerifyReactions(reaction) {
  if (!reaction?.users?.fetch || !reaction.message?.guild) return 0;

  let synchronizedCount = 0;
  let afterUserId;
  while (true) {
    const users = await reaction.users
      .fetch({ limit: 100, ...(afterUserId ? { after: afterUserId } : {}) })
      .catch((error) => {
        console.warn("[VerifyReaction] Failed to fetch existing reaction users:", error?.message || error);
        return null;
      });
    if (!users?.size) break;

    for (const user of users.values()) {
      if (user.bot) continue;
      const result = await grantVerificationRoles(
        reaction.message.guild,
        user.id,
        `Synchronized existing verification reaction ${VERIFY_REACTION_EMOJI_ID}`
      );
      if (result.ok && !result.alreadyVerified) {
        synchronizedCount += 1;
      } else if (!result.ok && result.reason !== "missing_member") {
        console.warn(
          `[VerifyReaction] Could not synchronize both verification roles for ${user.id}:`,
          result.error?.message || result.reason
        );
      }
    }

    if (users.size < 100) break;
    afterUserId = users.last()?.id;
    if (!afterUserId) break;
  }

  return synchronizedCount;
}

async function ensureVerifyReaction(client) {
  if (!VERIFY_REACTION_CHANNEL_ID || !VERIFY_REACTION_MESSAGE_ID || VERIFY_ROLE_IDS.length === 0) {
    return null;
  }

  const channel =
    client.channels.cache.get(VERIFY_REACTION_CHANNEL_ID) ||
    (await client.channels.fetch(VERIFY_REACTION_CHANNEL_ID).catch(() => null));
  if (!channel?.isTextBased?.() || !channel.messages?.fetch) {
    throw new Error(`Verification channel ${VERIFY_REACTION_CHANNEL_ID} was not found or is not text-based.`);
  }

  const message = await channel.messages.fetch(VERIFY_REACTION_MESSAGE_ID).catch(() => null);
  if (!message) {
    throw new Error(`Verification message ${VERIFY_REACTION_MESSAGE_ID} was not found in channel ${VERIFY_REACTION_CHANNEL_ID}.`);
  }

  let verifyReaction = message.reactions.cache.get(VERIFY_REACTION_EMOJI_ID);
  if (!verifyReaction?.me) {
    verifyReaction = await message.react(VERIFY_REACTION_EMOJI_ID);
  }

  await synchronizeExistingVerifyReactions(verifyReaction);

  return message;
}

function buildVerifyPanelEmbed() {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.verifyPanel.panel());
}

function buildVerifyPanelButtons(guildId) {
  const tosUrl = `https://discord.com/channels/${guildId}/${TOS_CHANNEL_ID}`;

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setURL(tosUrl)
        .setEmoji({ id: "1490186322911039550", name: "dns_bnsify" })
        .setLabel(PLAIN_TEXT_COPY.commands.verifyPanel.buttons.tos),
      new ButtonBuilder()
        .setCustomId(VERIFY_BUTTON_ID)
        .setStyle(ButtonStyle.Secondary)
        .setEmoji({ id: "1490186330150277160", name: "dns_bnsify", animated: true })
        .setLabel(PLAIN_TEXT_COPY.commands.verifyPanel.buttons.verify)
    )
  ];
}

async function handleVerifyButton(interaction) {
  if (interaction.customId !== VERIFY_BUTTON_ID) {
    return false;
  }

  if (!interaction.inGuild()) {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.verifyPanel.inGuildOnly,
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  if (!member) {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.verifyPanel.missingMember,
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  const role =
    interaction.guild.roles.cache.get(VERIFY_ROLE_ID) ||
    (await interaction.guild.roles.fetch(VERIFY_ROLE_ID).catch(() => null));

  if (!role) {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.verifyPanel.missingRole,
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  if (member.roles.cache.has(VERIFY_ROLE_ID)) {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.verifyPanel.alreadyVerified(role),
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  try {
    await member.roles.add(VERIFY_ROLE_ID, "Self-verified via verify panel button");
  } catch {
    await interaction.reply({
      content: PLAIN_TEXT_COPY.commands.verifyPanel.assignFailed,
      flags: MessageFlags.Ephemeral
    });
    return true;
  }

  await interaction.reply({
    content: PLAIN_TEXT_COPY.commands.verifyPanel.verified(role),
    flags: MessageFlags.Ephemeral
  });
  return true;
}

module.exports = {
  prefixOnly: true,
  VERIFY_BUTTON_ID,
  VERIFY_REACTION_CHANNEL_ID,
  VERIFY_REACTION_EMOJI_ID,
  VERIFY_REACTION_MESSAGE_ID,
  VERIFY_ROLE_IDS,
  buildVerifyPanelEmbed,
  buildVerifyPanelButtons,
  ensureVerifyReaction,
  handleVerifyButton,
  handleVerifyReaction,
  handleVerifyReactionRemove,
  async sendVerifyPanel(channel, guildId, client) {
    const panelMessage = await channel.send({
      embeds: [buildVerifyPanelEmbed()],
      components: buildVerifyPanelButtons(guildId)
    });

    if (typeof client?.registerInteractiveMessage === "function") {
      client.registerInteractiveMessage(panelMessage);
    }

    return panelMessage;
  }
};
