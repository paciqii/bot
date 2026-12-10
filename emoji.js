const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags
} = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.emoji.error(message));
}

function buildResultEmbed({
  sourceGuild,
  targetGuild,
  attempted,
  created,
  skippedDuplicate,
  skippedNoSpace,
  failed,
  includeAnimated,
  replaceExisting,
  failSamples
}) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(
      EMBED_COPY.commands.emoji.result({
        sourceGuild,
        targetGuild,
        attempted,
        created,
        skippedDuplicate,
        skippedNoSpace,
        failed,
        includeAnimated,
        replaceExisting,
        failSamples
      })
    )
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function resolveGuildId(rawInput) {
  const value = String(rawInput || "").trim();
  if (!value) return null;

  const match = value.match(/(\d{17,20})/);
  return match ? match[1] : null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.emoji.name)
    .setDescription(COMMAND_META.emoji.description)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageEmojisAndStickers)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.emoji.subcommands.stealBulk.name)
        .setDescription(COMMAND_META.emoji.subcommands.stealBulk.description)
        .addStringOption((option) =>
          option
            .setName(COMMAND_META.emoji.subcommands.stealBulk.options.sourceGuild.name)
            .setDescription(COMMAND_META.emoji.subcommands.stealBulk.options.sourceGuild.description)
            .setRequired(true)
        )
        .addBooleanOption((option) =>
          option
            .setName(COMMAND_META.emoji.subcommands.stealBulk.options.includeAnimated.name)
            .setDescription(COMMAND_META.emoji.subcommands.stealBulk.options.includeAnimated.description)
            .setRequired(false)
        )
        .addBooleanOption((option) =>
          option
            .setName(COMMAND_META.emoji.subcommands.stealBulk.options.replaceExisting.name)
            .setDescription(COMMAND_META.emoji.subcommands.stealBulk.options.replaceExisting.description)
            .setRequired(false)
        )
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.emoji.subcommands.stealBulk.options.maxCount.name)
            .setDescription(COMMAND_META.emoji.subcommands.stealBulk.options.maxCount.description)
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(200)
        )
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    if (subcommand !== "steal-bulk") {
      await interaction.reply({
        embeds: [buildErrorEmbed("Unknown subcommand.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const sourceGuildRaw = interaction.options.getString("source_guild", true);
    const sourceGuildId = resolveGuildId(sourceGuildRaw);
    const includeAnimated = interaction.options.getBoolean("include_animated") ?? true;
    const replaceExisting = interaction.options.getBoolean("replace_existing") ?? false;
    const maxCount = interaction.options.getInteger("max_count") ?? 50;

    if (!sourceGuildId) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Invalid source guild ID.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (sourceGuildId === interaction.guild.id) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Source guild can't be the same as this guild.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetGuild = interaction.guild;
    const me = targetGuild.members.me ?? (await targetGuild.members.fetchMe().catch(() => null));

    if (!me?.permissions?.has(PermissionFlagsBits.ManageEmojisAndStickers)) {
      await interaction.editReply({
        embeds: [buildErrorEmbed("I need `Manage Emojis and Stickers` permission in this server.")]
      });
      return;
    }

    const sourceGuild = await interaction.client.guilds.fetch(sourceGuildId).catch(() => null);
    if (!sourceGuild) {
      await interaction.editReply({
        embeds: [buildErrorEmbed("I couldn't access that source guild. Make sure I'm in it.")]
      });
      return;
    }

    await Promise.all([
      sourceGuild.emojis.fetch().catch(() => null),
      targetGuild.emojis.fetch().catch(() => null)
    ]);

    const sourceList = Array.from(sourceGuild.emojis.cache.values()).filter((emoji) =>
      includeAnimated ? true : !emoji.animated
    );

    if (!sourceList.length) {
      await interaction.editReply({
        embeds: [buildErrorEmbed("No source emojis found with your current filter.")]
      });
      return;
    }

    const targetLimit = Number.parseInt(targetGuild.maximumEmojis, 10) || 50;
    let staticCount = targetGuild.emojis.cache.filter((emoji) => !emoji.animated).size;
    let animatedCount = targetGuild.emojis.cache.filter((emoji) => emoji.animated).size;

    let attempted = 0;
    let created = 0;
    let skippedDuplicate = 0;
    let skippedNoSpace = 0;
    let failed = 0;
    const failSamples = [];

    for (const sourceEmoji of sourceList) {
      if (attempted >= maxCount) break;
      attempted += 1;

      const duplicate = targetGuild.emojis.cache.find(
        (emoji) => emoji.name === sourceEmoji.name && emoji.animated === sourceEmoji.animated
      );

      if (duplicate && !replaceExisting) {
        skippedDuplicate += 1;
        continue;
      }

      if (duplicate && replaceExisting) {
        const deleted = await duplicate.delete("Emoji steal-bulk replace existing").catch(() => null);
        if (!deleted) {
          failed += 1;
          if (failSamples.length < 5) {
            failSamples.push(`${sourceEmoji.name}: couldn't delete existing duplicate`);
          }
          continue;
        }

        if (sourceEmoji.animated) {
          animatedCount = Math.max(0, animatedCount - 1);
        } else {
          staticCount = Math.max(0, staticCount - 1);
        }
      }

      if (sourceEmoji.animated && animatedCount >= targetLimit) {
        skippedNoSpace += 1;
        continue;
      }

      if (!sourceEmoji.animated && staticCount >= targetLimit) {
        skippedNoSpace += 1;
        continue;
      }

      try {
        const newEmoji = await targetGuild.emojis.create({
          attachment: sourceEmoji.imageURL({ extension: sourceEmoji.animated ? "gif" : "png", size: 256 }),
          name: sourceEmoji.name,
          reason: `Bulk emoji steal by ${interaction.user.tag} from ${sourceGuild.id}`
        });

        if (newEmoji.animated) animatedCount += 1;
        else staticCount += 1;
        created += 1;
      } catch (error) {
        failed += 1;
        if (failSamples.length < 5) {
          failSamples.push(`${sourceEmoji.name}: ${error?.message || "unknown error"}`);
        }
      }
    }

    await interaction.editReply({
      embeds: [
        buildResultEmbed({
          sourceGuild,
          targetGuild,
          attempted,
          created,
          skippedDuplicate,
          skippedNoSpace,
          failed,
          includeAnimated,
          replaceExisting,
          failSamples
        })
      ]
    });
  }
};

