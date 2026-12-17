const { Client, Collection } = require("discord.js");
require("dotenv").config({ quiet: true });

if (!process.env.TOKEN) {
  console.error("[STARTUP] A variável TOKEN não está configurada no .env.");
  process.exit(1);
}

const client = new Client({ intents: 53608447 });
client.slashCommands = new Collection();
client.interactions = new Collection();

client.on("error", (error) => {
  console.error("[DISCORD] Erro no cliente:", error);
});

client.on("shardError", (error, shardId) => {
  console.error(`[DISCORD] Erro no shard ${shardId}:`, error);
});

require("./handlers/eventHandler").loadEvents(client);

client.login(process.env.TOKEN).catch((error) => {
  console.error("[STARTUP] Não foi possível conectar o bot ao Discord:", error);
  process.exitCode = 1;
});
