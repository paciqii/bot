const path = require("node:path");
const { collectRuntimeCommands, collectSlashCommandBodies } = require("./utils/commandLoader");

const commandsDir = path.join(__dirname, "commands");
const runtimeCommands = collectRuntimeCommands(commandsDir);
const slashCommandBodies = collectSlashCommandBodies(commandsDir);

console.log(
  `Loaded ${runtimeCommands.size} runtime command(s) and ${slashCommandBodies.length} slash command body/bodies successfully.`
);
