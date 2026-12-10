const fs = require("node:fs");
const path = require("node:path");

function getCommandModules(commandsDir) {
  const resolvedDir = path.resolve(commandsDir);
  const commandFiles = fs.readdirSync(resolvedDir).filter((file) => file.endsWith(".js"));

  return commandFiles.map((file) => {
    const filePath = path.join(resolvedDir, file);
    return {
      file,
      filePath,
      command: require(filePath)
    };
  });
}

function collectRuntimeCommands(commandsDir, { warn = console.warn } = {}) {
  const commands = new Map();

  for (const { filePath, command } of getCommandModules(commandsDir)) {
    if (command?.prefixOnly === true) continue;

    if ("data" in command && "execute" in command) {
      commands.set(command.data.name, command);
      continue;
    }

    warn(`Command at ${filePath} is missing "data" or "execute".`);
  }

  return commands;
}

function collectSlashCommandBodies(commandsDir, { warn = console.warn } = {}) {
  const commands = [];

  for (const { filePath, command } of getCommandModules(commandsDir)) {
    if (command?.prefixOnly === true) continue;

    if ("data" in command) {
      commands.push(command.data.toJSON());
      continue;
    }

    warn(`Skipping ${filePath} because it has no "data".`);
  }

  return commands;
}

module.exports = {
  collectRuntimeCommands,
  collectSlashCommandBodies
};
