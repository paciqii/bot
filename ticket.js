const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const {
  canManageTicketAccess,
  ensureTicketAccessRoleConfigsLoaded,
  getTicketAccessRoleConfig,
  saveTicketAccessRoleConfig
} = require("../utils/ticketAccess");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const ACTION_CHOICES = [
  { name: "add roles", value: "add" },
  { name: "remove roles", value: "remove" },
  { name: "view roles", value: "list" },
  { name: "clear roles", value: "clear" }
];

function buildAccessSubcommand(subcommand, name, description) {
  let builder = subcommand
    .setName(name)
    .setDescription(description)
    .addStringOption((option) =>
      option
        .setName("action")
        .setDescription("Add, remove, view, or clear roles")
        .setRequired(true)
        .addChoices(...ACTION_CHOICES)
    );

  for (let index = 1; index <= 5; index += 1) {
    builder = builder.addRoleOption((option) =>
      option
        .setName(index === 1 ? "role" : `role_${index}`)
        .setDescription(index === 1 ? "Role to update" : `Optional role ${index}`)
        .setRequired(false)
    );
  }
  return builder;
}

function buildEmbed(description, error = false) {
  return new EmbedBuilder().setColor(error ? ERROR_COLOR : THEME_COLOR).setDescription(description);
}

function getSelectedRoleIds(interaction) {
  const roleIds = [];
  for (let index = 1; index <= 5; index += 1) {
    const optionName = index === 1 ? "role" : `role_${index}`;
    const role = interaction.options.getRole(optionName);
    if (role?.id && !roleIds.includes(role.id)) roleIds.push(role.id);
  }
  return roleIds;
}

function formatRoleList(title, roleIds) {
  const lines = roleIds.length ? roleIds.map((roleId) => `• <@&${roleId}>`).join("\n") : "*No roles configured.*";
  return `### ${title}\n${lines}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("ticket")
    .setDescription("Manage ticket access roles.")
    .setDMPermission(false)
    .addSubcommand((subcommand) =>
      buildAccessSubcommand(subcommand, "blacklist", "Manage roles that cannot open any ticket.")
    )
    .addSubcommand((subcommand) =>
      buildAccessSubcommand(subcommand, "whitelist", "Manage roles that may open tickets while they are closed.")
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({ content: "This command only works in a server.", flags: MessageFlags.Ephemeral });
      return;
    }
    if (!canManageTicketAccess(interaction)) {
      await interaction.reply({
        content: "Only the server owner or an administrator can manage ticket access roles.",
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await ensureTicketAccessRoleConfigsLoaded(interaction.client);

    const listType = interaction.options.getSubcommand();
    const action = interaction.options.getString("action", true);
    const selectedRoleIds = getSelectedRoleIds(interaction);
    const current = getTicketAccessRoleConfig(interaction.client, interaction.guildId);
    const targetKey = listType === "blacklist" ? "blacklistedRoleIds" : "whitelistedRoleIds";
    const oppositeKey = listType === "blacklist" ? "whitelistedRoleIds" : "blacklistedRoleIds";
    const displayName = listType === "blacklist" ? "ticket blacklist" : "ticket whitelist";

    if (action === "list") {
      await interaction.editReply({
        embeds: [buildEmbed(formatRoleList(displayName, current[targetKey]))],
        allowedMentions: { parse: [], roles: [], users: [], repliedUser: false }
      });
      return;
    }

    if (["add", "remove"].includes(action) && !selectedRoleIds.length) {
      await interaction.editReply({
        embeds: [buildEmbed("Select at least one role when adding or removing ticket access roles.", true)]
      });
      return;
    }

    const next = {
      ...current,
      blacklistedRoleIds: [...current.blacklistedRoleIds],
      whitelistedRoleIds: [...current.whitelistedRoleIds],
      updatedByUserId: interaction.user.id
    };

    if (action === "clear") {
      next[targetKey] = [];
    } else if (action === "add") {
      next[targetKey] = [...new Set([...next[targetKey], ...selectedRoleIds])];
      next[oppositeKey] = next[oppositeKey].filter((roleId) => !selectedRoleIds.includes(roleId));
    } else if (action === "remove") {
      next[targetKey] = next[targetKey].filter((roleId) => !selectedRoleIds.includes(roleId));
    }

    const saved = await saveTicketAccessRoleConfig(interaction.client, next);
    if (!saved) {
      await interaction.editReply({
        embeds: [buildEmbed("I couldn't save the ticket access roles. Check the database connection and try again.", true)]
      });
      return;
    }

    const actionText = action === "clear" ? "cleared" : action === "add" ? "updated" : "roles removed";
    await interaction.editReply({
      embeds: [
        buildEmbed(
          `${formatRoleList(displayName, saved[targetKey])}\n\n-# ${displayName} ${actionText} by <@${interaction.user.id}>.`
        )
      ],
      allowedMentions: { parse: [], roles: [], users: [], repliedUser: false }
    });
  }
};
