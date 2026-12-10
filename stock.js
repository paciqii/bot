const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits
} = require("discord.js");
const { getGuildStockConfig, upsertGuildStockConfig } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY, PLAIN_TEXT_COPY } = require("../constants/editableContent");
const { SERVER_CONFIG } = require("../config/server");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const ADMIN_ROLE_ID = SERVER_CONFIG.roles.admin;
const STOCK_EDITOR_ROLE_IDS = SERVER_CONFIG.roles.stockEditor;

function canEditStock(member) {
  if (member?.permissions?.has?.(PermissionFlagsBits.ManageGuild)) {
    return true;
  }

  return STOCK_EDITOR_ROLE_IDS.some((roleId) => member?.roles?.cache?.has?.(roleId));
}

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.stock.error(message));
}

function buildStockEmbed(guild, stockConfig) {
  const guildIcon = guild?.iconURL?.({ extension: "png", size: 256 });
  const robuxText =
    String(stockConfig?.robuxText || "").trim() || PLAIN_TEXT_COPY.commands.stock.defaultRobuxText;
  const updatedLine = PLAIN_TEXT_COPY.commands.stock.updatedLine(
    stockConfig?.updatedByUserId,
    stockConfig?.updatedAtMs
  );

  const embed = new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      EMBED_COPY.commands.stock.view({
        robuxText,
        updatedLine
      })
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });

  if (guildIcon) {
    embed.setThumbnail(guildIcon);
  }

  return embed;
}

function buildUpdatedEmbed(robuxText) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.stock.updated(robuxText))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

module.exports = {
  buildStockEmbed,
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.stock.name)
    .setDescription(COMMAND_META.stock.description)
    .addStringOption((option) =>
      option
        .setName(COMMAND_META.stock.options.edit.name)
        .setDescription(COMMAND_META.stock.options.edit.description)
        .setRequired(false)
        .setMaxLength(1500)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stock.inGuildOnly)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const editValueRaw = interaction.options.getString("edit");

    if (editValueRaw !== null) {
      if (!canEditStock(interaction.member)) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stock.noPermission)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const editValue = String(editValueRaw || "").trim();
      if (!editValue) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stock.emptyEdit)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const saved = await upsertGuildStockConfig({
        guildId: interaction.guild.id,
        robuxText: editValue,
        updatedByUserId: interaction.user.id,
        updatedAtMs: Date.now()
      });

      if (!saved) {
        await interaction.reply({
          embeds: [buildErrorEmbed(PLAIN_TEXT_COPY.commands.stock.saveFailed)],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      await interaction.reply({
        embeds: [buildUpdatedEmbed(saved.robuxText), buildStockEmbed(interaction.guild, saved)],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const stockConfig = await getGuildStockConfig(interaction.guild.id);
    await interaction.reply({
      embeds: [buildStockEmbed(interaction.guild, stockConfig)],
      flags: MessageFlags.Ephemeral
    });
  }
};
