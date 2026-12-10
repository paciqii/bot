const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");
const { adoptEconomyPet } = require("../services/stateStore");
const { COMMAND_META, EMBED_COPY } = require("../constants/editableContent");

const THEME_COLOR = 0xffedfa;
const ERROR_COLOR = 0xffedfa;

const PETS = [
  "kitten",
  "bunny",
  "fox",
  "puppy",
  "hamster",
  "duck",
  "panda",
  "raccoon",
  "baby dragon",
  "otter"
];

function buildErrorEmbed(message) {
  return new EmbedBuilder().setColor(ERROR_COLOR).setDescription(EMBED_COPY.commands.adoptError(message));
}

function pickRandomPet() {
  return PETS[Math.floor(Math.random() * PETS.length)] || "pet";
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName(COMMAND_META.adopt.name)
    .setDescription(COMMAND_META.adopt.description),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        embeds: [buildErrorEmbed("This command only works in a server.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const randomPet = pickRandomPet();
    const adopted = await adoptEconomyPet(interaction.guild.id, interaction.user.id, randomPet);

    if (!adopted?.ok) {
      await interaction.reply({
        embeds: [buildErrorEmbed("Could not adopt a pet right now. Please try again.")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(THEME_COLOR)
      .setDescription(EMBED_COPY.commands.adoptSuccess(randomPet))
      .setFooter({ text: EMBED_COPY.shared.footers.default });

    await interaction.reply({ embeds: [embed] });
  }
};

