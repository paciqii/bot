const { PermissionFlagsBits, PermissionsBitField } = require("discord.js");

const TICKET_ACCESS_ALLOW = Object.freeze([
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.CreateInstantInvite,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.EmbedLinks,
  PermissionFlagsBits.AttachFiles,
  PermissionFlagsBits.AddReactions,
  PermissionFlagsBits.UseExternalEmojis,
  PermissionFlagsBits.UseExternalStickers,
  PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.UseApplicationCommands
]);

const TICKET_ACCESS_DENY = Object.freeze([
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageWebhooks,
  PermissionFlagsBits.SendMessagesInThreads,
  PermissionFlagsBits.CreatePublicThreads,
  PermissionFlagsBits.CreatePrivateThreads,
  PermissionFlagsBits.MentionEveryone,
  PermissionFlagsBits.ManageMessages,
  PermissionFlagsBits.PinMessages,
  PermissionFlagsBits.BypassSlowmode,
  PermissionFlagsBits.ManageThreads,
  PermissionFlagsBits.SendTTSMessages,
  PermissionFlagsBits.SendVoiceMessages,
  PermissionFlagsBits.SendPolls,
  PermissionFlagsBits.UseEmbeddedActivities,
  PermissionFlagsBits.UseExternalApps
]);

const TICKET_ACCESS_PERMISSION_OPTIONS = Object.freeze({
  ViewChannel: true,
  ManageChannels: false,
  ManageRoles: false,
  ManageWebhooks: false,
  CreateInstantInvite: true,
  SendMessages: true,
  SendMessagesInThreads: false,
  CreatePublicThreads: false,
  CreatePrivateThreads: false,
  EmbedLinks: true,
  AttachFiles: true,
  AddReactions: true,
  UseExternalEmojis: true,
  UseExternalStickers: true,
  MentionEveryone: false,
  ManageMessages: false,
  PinMessages: false,
  BypassSlowmode: false,
  ManageThreads: false,
  ReadMessageHistory: true,
  SendTTSMessages: false,
  SendVoiceMessages: false,
  SendPolls: false,
  UseApplicationCommands: true,
  UseEmbeddedActivities: false,
  UseExternalApps: false
});

function buildTicketAccessOverwrite(id) {
  return {
    id,
    allow: [...TICKET_ACCESS_ALLOW],
    deny: [...TICKET_ACCESS_DENY]
  };
}

function buildTicketHiddenOverwrite(id) {
  return {
    id,
    deny: [PermissionFlagsBits.ViewChannel, ...TICKET_ACCESS_DENY]
  };
}

function mergePermissionOptions(overwrite, options) {
  const allow = new PermissionsBitField(overwrite?.allow?.bitfield || overwrite?.allow || 0n);
  const deny = new PermissionsBitField(overwrite?.deny?.bitfield || overwrite?.deny || 0n);

  for (const [permissionName, permissionValue] of Object.entries(options)) {
    const permission = PermissionFlagsBits[permissionName];
    if (typeof permission !== "bigint") continue;

    if (permissionValue === true) {
      allow.add(permission);
      deny.remove(permission);
    } else if (permissionValue === false) {
      deny.add(permission);
      allow.remove(permission);
    }
  }

  return {
    allow: allow.bitfield,
    deny: deny.bitfield
  };
}

function hasExplicitViewAccess(overwrite) {
  return overwrite?.allow?.has?.(PermissionFlagsBits.ViewChannel) === true;
}

async function syncExistingTicketChannelPermissions(channel, everyoneRoleId) {
  if (!channel?.permissionOverwrites?.cache || !channel?.permissionOverwrites?.set || !everyoneRoleId) {
    return { ok: false, changed: false };
  }

  const currentOverwrites = [...channel.permissionOverwrites.cache.values()];
  const nextOverwrites = [];
  let foundEveryoneOverwrite = false;
  let changed = false;

  for (const overwrite of currentOverwrites) {
    let permissionOptions = null;
    if (overwrite.id === everyoneRoleId) {
      foundEveryoneOverwrite = true;
      permissionOptions = {
        ...Object.fromEntries(
          Object.entries(TICKET_ACCESS_PERMISSION_OPTIONS).filter(
            ([, permissionValue]) => permissionValue === false
          )
        ),
        ViewChannel: false
      };
    } else if (hasExplicitViewAccess(overwrite)) {
      permissionOptions = TICKET_ACCESS_PERMISSION_OPTIONS;
    }

    const merged = permissionOptions
      ? mergePermissionOptions(overwrite, permissionOptions)
      : {
          allow: overwrite.allow.bitfield,
          deny: overwrite.deny.bitfield
        };

    if (merged.allow !== overwrite.allow.bitfield || merged.deny !== overwrite.deny.bitfield) {
      changed = true;
    }

    nextOverwrites.push({
      id: overwrite.id,
      type: overwrite.type,
      allow: merged.allow,
      deny: merged.deny
    });
  }

  if (!foundEveryoneOverwrite) {
    const hiddenOverwrite = buildTicketHiddenOverwrite(everyoneRoleId);
    nextOverwrites.push({
      ...hiddenOverwrite,
      type: 0
    });
    changed = true;
  }

  if (!changed) return { ok: true, changed: false };

  await channel.permissionOverwrites.set(nextOverwrites, "Normalize ticket channel permissions");
  return { ok: true, changed: true };
}

module.exports = {
  TICKET_ACCESS_ALLOW,
  TICKET_ACCESS_DENY,
  TICKET_ACCESS_PERMISSION_OPTIONS,
  buildTicketAccessOverwrite,
  buildTicketHiddenOverwrite,
  syncExistingTicketChannelPermissions
};
