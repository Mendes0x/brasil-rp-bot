const { readdirSync } = require("fs");
const path = require("path");

module.exports = {
  async loadEvents(client) {
    const eventsDir = path.join(process.cwd(), "Events");
    const folders = readdirSync(eventsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory());

    for (const folder of folders) {
      const folderPath = path.join(eventsDir, folder.name);
      const files = readdirSync(folderPath).filter((file) => file.endsWith(".js"));

      for (const file of files) {
        const filePath = path.join(folderPath, file);
        try {
          delete require.cache[require.resolve(filePath)];
          const event = require(filePath);

          // Alguns arquivos dentro de Events/ são módulos auxiliares, não listeners.
          // Ex.: dbManager, moonlinkSetup e playerStart são importados diretamente pelo ready.js.
          const looksLikeEvent =
            event !== null &&
            typeof event === "object" &&
            ("name" in event || "execute" in event || "once" in event);

          if (!looksLikeEvent) continue;

          if (!event.name || typeof event.execute !== "function") {
            console.warn(`[EVENT] Definição de evento inválida: ${folder.name}/${file}`);
            continue;
          }

          const listener = (...args) => {
            Promise.resolve(event.execute(...args, client)).catch((error) => {
              console.error(`[EVENT] Falha em ${event.name} (${folder.name}/${file}):`, error);
            });
          };

          if (event.once) client.once(event.name, listener);
          else client.on(event.name, listener);
        } catch (error) {
          console.error(`[EVENT] Não foi possível carregar ${folder.name}/${file}:`, error);
        }
      }
    }

    console.info("[EVENT] Eventos carregados.");
  },
};
