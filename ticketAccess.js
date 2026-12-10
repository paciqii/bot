const { PermissionFlagsBits } = require("discord.js");
const {
  loadTicketAccessRoleConfigsByGuild,
  upsertTicketAccessRoleConfig
} = require("../services/stateStore");
const { memberHasAdminRole } = require("./adminRole");

const BLACKLISTED_TICKET_MESSAGE =
  "You can't open a ticket because one of your roles is blacklisted. If you think this is a mistake, please reach out to staff or an owner.";

function buildDefaultTicketAccessConfig(guildId) {
  return {
    guildId: String(guildId || "").trim(),
    blacklistedRoleIds: [],
    whitelistedRoleIds: [],
    updatedByUserId: null,
    updatedAtMs: 0
  };
}

function ensureTicketAccessStore(client) {
  if (!(client.ticketAccessRoleConfigs instanceof Map)) {
    client.ticketAccessRoleConfigs = new Map();
  }
  return client.ticketAccessRoleConfigs;
}

async function ensureTicketAccessRoleConfigsLoaded(client) {
  if (client.ticketAccessRoleConfigsLoaded) return ensureTicketAccessStore(client);
  if (!client.ticketAccessRoleConfigsLoadPromise) {
    client.ticketAccessRoleConfigsLoadPromise = loadTicketAccessRoleConfigsByGuild()
      .then((restored) => {
        client.ticketAccessRoleConfigs = restored instanceof Map ? restored : new Map();
        client.ticketAccessRoleConfigsLoaded = true;
        return client.ticketAccessRoleConfigs;
      })
      .finally(() => {
        client.ticketAccessRoleConfigsLoadPromise = null;
      });
  }
  return client.ticketAccessRoleConfigsLoadPromise;
}

function getTicketAccessRoleConfig(client, guildId) {
  const guildKey = String(guildId || "").trim();
  return ensureTicketAccessStore(client).get(guildKey) || buildDefaultTicketAccessConfig(guildKey);
}

function getMemberRoleIds(member) {
  const roleIds = new Set();
  const cachedRoles = member?.roles?.cache;
  if (cachedRoles?.keys) {
    for (const roleId of cachedRoles.keys()) roleIds.add(String(roleId));
  }
  if (Array.isArray(member?.roles)) {
    for (const roleId of member.roles) roleIds.add(String(roleId));
  }
  if (Array.isArray(member?.roles?.value)) {
    for (const roleId of member.roles.value) roleIds.add(String(roleId));
  }
  if (Array.isArray(member?._roles)) {
    for (const roleId of member._roles) roleIds.add(String(roleId));
  }
  if (member?.guild?.id) roleIds.add(String(member.guild.id));
  return [...roleIds];
}

async function evaluateTicketOpeningRoles(client, guildId, member) {
  await ensureTicketAccessRoleConfigsLoaded(client);
  const config = getTicketAccessRoleConfig(client, guildId);
  const roleIds = new Set(getMemberRoleIds(member));
  roleIds.add(String(guildId || ""));
  const blacklisted = config.blacklistedRoleIds.some((roleId) => roleIds.has(roleId));
  const whitelisted = !blacklisted && config.whitelistedRoleIds.some((roleId) => roleIds.has(roleId));
  return { blacklisted, whitelisted, config };
}

function canManageTicketAccess(interaction) {
  if (!interaction?.inGuild?.()) return false;
  if (interaction.guild?.ownerId === interaction.user?.id) return true;
  if (memberHasAdminRole(interaction.member)) return true;
  return Boolean(interaction.memberPermissions?.has?.(PermissionFlagsBits.Administrator));
}

async function saveTicketAccessRoleConfig(client, config) {
  const saved = await upsertTicketAccessRoleConfig(config);
  if (!saved) return null;
  ensureTicketAccessStore(client).set(saved.guildId, saved);
  client.ticketAccessRoleConfigsLoaded = true;
  return saved;
}

module.exports = {
  BLACKLISTED_TICKET_MESSAGE,
  buildDefaultTicketAccessConfig,
  canManageTicketAccess,
  ensureTicketAccessRoleConfigsLoaded,
  evaluateTicketOpeningRoles,
  getMemberRoleIds,
  getTicketAccessRoleConfig,
  saveTicketAccessRoleConfig
};
