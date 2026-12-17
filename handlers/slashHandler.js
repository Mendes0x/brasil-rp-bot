const { readdirSync } = require("fs");
const path = require("path");

module.exports = {
  async loadSlash(client) {
    const root = path.join(process.cwd(), "slashcommands");
    const commands = [];
    const names = new Set();
    const categories = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory());

    for (const category of categories) {
      const categoryPath = path.join(root, category.name);
      const files = readdirSync(categoryPath).filter((file) => file.endsWith(".js"));

      for (const file of files) {
        const filePath = path.join(categoryPath, file);
        try {
          delete require.cache[require.resolve(filePath)];
          const command = require(filePath);
          if (!command?.data?.name || typeof command.execute !== "function") {
            console.warn(`[COMMAND] Arquivo ignorado por formato inválido: ${category.name}/${file}`);
            continue;
          }
          if (names.has(command.data.name)) {
            console.error(`[COMMAND] Nome duplicado ignorado: /${command.data.name} (${category.name}/${file})`);
            continue;
          }

          names.add(command.data.name);
          client.slashCommands.set(command.data.name, command);
          commands.push(command.data.toJSON());
        } catch (error) {
          console.error(`[COMMAND] Não foi possível carregar ${category.name}/${file}:`, error);
        }
      }
    }

    const ALLOWED_GUILD_ID = "1553816565223530606";

    // Remove comandos globais antigos e publica os comandos somente no Brasil RP.
    await client.application.commands.set([], null);
    await client.application.commands.set(commands, ALLOWED_GUILD_ID);
    console.info(`[COMMAND] ${commands.length} comandos registrados exclusivamente no servidor ${ALLOWED_GUILD_ID}.`);
  },
};
