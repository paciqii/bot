const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;
const MIN_VALUE = 1;
const DEFAULT_MAX_VALUE = 100;
const HARD_MAX_VALUE = 100000;

function buildErrorEmbed(message) {
  return new EmbedBuilder()
    .setColor(ERROR_COLOR)
    .setDescription(EMBED_COPY.commands.guessNumber.error(message));
}

function buildSetEmbed({ hostUser, upTo }) {
  return new EmbedBuilder()
    .setColor(THEME_COLOR)
    .setDescription(EMBED_COPY.commands.guessNumber.set({ hostUser, upTo }))
    .setFooter({ text: EMBED_COPY.shared.footers.default });
}

function getChannelGameStore(client) {
  if (!client.guessNumberGames) {
    client.guessNumberGames = new Map();
  }

  return client.guessNumberGames;
}

function getChannelGameKey(interaction) {
  return `${interaction.guild.id}:${interaction.channel.id}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.guessNumber.name)
    .setDescription(COMMAND_META.guessNumber.description)
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.guessNumber.subcommands.set.name)
        .setDescription(COMMAND_META.guessNumber.subcommands.set.description)
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.guessNumber.subcommands.set.options.number.name)
            .setDescription(COMMAND_META.guessNumber.subcommands.set.options.number.description)
            .setRequired(true)
            .setMinValue(MIN_VALUE)
            .setMaxValue(HARD_MAX_VALUE)
        )
        .addIntegerOption((option) =>
          option
            .setName(COMMAND_META.guessNumber.subcommands.set.options.upTo.name)
            .setDescription(COMMAND_META.guessNumber.subcommands.set.options.upTo.description)
            .setRequired(false)
            .setMinValue(MIN_VALUE)
            .setMaxValue(HARD_MAX_VALUE)
        )
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName(COMMAND_META.guessNumber.subcommands.end.name)
        .setDescription(COMMAND_META.guessNumber.subcommands.end.description)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const gameStore = getChannelGameStore(interaction.client);
    const gameKey = getChannelGameKey(interaction);
    const subcommand = interaction.options.getSubcommand();

    if (subcommand === "set") {
      const number = interaction.options.getInteger("number", true);
      const upToRaw = interaction.options.getInteger("up_to");
      const upTo = upToRaw ?? DEFAULT_MAX_VALUE;

      if (number > upTo) {
        await interaction.reply({
          embeds: [buildErrorEmbed("`number` cannot be higher than `up_to`.")],
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      gameStore.set(gameKey, {
        hostId: interaction.user.id,
        number,
        upTo,
        attempts: 0,
        createdAtMs: Date.now()
      });

      await interaction.reply({
        embeds: [buildSetEmbed({ hostUser: interaction.user, upTo })]
      });
      return;
    }

    if (subcommand !== "end") {
      await interaction.reply({
        embeds: [buildErrorEmbed("Unknown subcommand.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const activeGame = gameStore.get(gameKey);
    if (!activeGame) {
      await interaction.reply({
        embeds: [buildErrorEmbed("There is no active game in this channel. Use `/guessnumber set` first.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (activeGame.hostId !== interaction.user.id) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Only the host who set the number can end this game.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    gameStore.delete(gameKey);

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(THEME_COLOR)
          .setDescription(EMBED_COPY.commands.guessNumber.ended(interaction.user.id))
          .setFooter({ text: EMBED_COPY.shared.footers.default })
      ]
    });
  }
};

