require("dotenv").config();
const path = require("node:path");
const { REST, Routes } = require("discord.js");
const { collectSlashCommandBodies } = require("./utils/commandLoader");

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;
const guildId = process.env.GUILD_ID;

if (!token || !clientId || !guildId) {
  throw new Error("Missing DISCORD_TOKEN, CLIENT_ID, or GUILD_ID in environment variables.");
}

const commandsPath = path.join(__dirname, "commands");
const commands = collectSlashCommandBodies(commandsPath);

const rest = new REST({ version: "10" }).setToken(token);

(async () => {
  try {
    console.log(`Refreshing ${commands.length} application (/) commands...`);
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), {
      body: commands
    });
    console.log("Successfully reloaded application (/) commands.");
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
})();
