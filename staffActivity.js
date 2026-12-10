const { SERVER_CONFIG } = require("../config/server");

const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;
const STAFF_ACTIVITY_TRACKED_ROLE_IDS = SERVER_CONFIG.roles.staffActivityTracked;
const STAFF_POINTS_PER_MESSAGE = 5;

function memberHasTrackedStaffRole(member) {
  if (!member) return false;

  const cachedRoles = member.roles?.cache;
  if (cachedRoles?.size) {
    return cachedRoles.some((role) => STAFF_ACTIVITY_TRACKED_ROLE_IDS.includes(role.id));
  }

  const rawRoleIds = Array.isArray(member.roles)
    ? member.roles
    : Array.isArray(member.roles?.value)
      ? member.roles.value
      : [];

  return rawRoleIds.some((roleId) => STAFF_ACTIVITY_TRACKED_ROLE_IDS.includes(roleId));
}

function resolveActivityLevel(pointsEarned) {
  const safePoints = Math.max(0, Number.parseInt(pointsEarned, 10) || 0);
  if (safePoints >= 10000) return "top staff";
  if (safePoints >= 7500) return "super active";
  if (safePoints >= 5000) return "very active";
  if (safePoints >= 2500) return "active";
  if (safePoints >= 1000) return "warming up";
  if (safePoints > 0) return "starting out";
  return "not active yet";
}

function sortStaffActivityRows(rows) {
  return [...rows].sort((left, right) => {
    const messageDiff = (Number(right?.messageCount) || 0) - (Number(left?.messageCount) || 0);
    if (messageDiff !== 0) return messageDiff;

    const xpDiff = (Number(right?.xp) || 0) - (Number(left?.xp) || 0);
    if (xpDiff !== 0) return xpDiff;

    return String(left?.userId || "").localeCompare(String(right?.userId || ""));
  });
}

function buildStaffPoints(messageCount) {
  return Math.max(0, Number.parseInt(messageCount, 10) || 0) * STAFF_POINTS_PER_MESSAGE;
}

module.exports = {
  ADMIN_ROLE_ID,
  STAFF_ACTIVITY_TRACKED_ROLE_IDS,
  STAFF_POINTS_PER_MESSAGE,
  memberHasTrackedStaffRole,
  resolveActivityLevel,
  sortStaffActivityRows,
  buildStaffPoints
};
