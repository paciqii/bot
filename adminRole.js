const { SERVER_CONFIG } = require("../config/server");
const { PermissionFlagsBits } = require("discord.js");

const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;

function memberHasAdminRole(member) {
  if (!member) return false;
  if (member.guild?.ownerId && member.guild.ownerId === (member.id || member.user?.id)) return true;
  if (member.permissions?.has?.(PermissionFlagsBits.Administrator)) return true;
  const roleIds = [ADMIN_ROLE_ID, ...SERVER_CONFIG.roles.ownerAccess].filter(Boolean);

  const cachedRoles = member.roles?.cache;
  if (cachedRoles?.has) {
    return roleIds.some((roleId) => cachedRoles.has(roleId));
  }

  const rawRoleIds = Array.isArray(member.roles)
    ? member.roles
    : Array.isArray(member.roles?.value)
      ? member.roles.value
      : [];

  return roleIds.some((roleId) => rawRoleIds.includes(roleId));
}

module.exports = {
  ADMIN_ROLE_ID,
  memberHasAdminRole
};
