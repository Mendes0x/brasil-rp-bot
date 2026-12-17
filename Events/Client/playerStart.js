"use strict";
const { createEmbed, COLORS } = require("../../utils/ui");
module.exports = (client) => {
  if (!client.manager) return;

  // Protege também sessões restauradas: cada faixa começa sem repetição/autoplay.
  client.manager.on("trackStart", async (player) => {
    try {
      player.autoPlay = false;
      if (typeof player.setLoop === "function") {
        await player.setLoop("off");
      } else {
        player.loop = "off";
      }
    } catch (error) {
      console.warn("[MÚSICA] Não foi possível desativar a repetição:", error?.code || error?.name || "Error");
    }
  });

  // O comando /tocar já confirma a faixa em um embed; evita duplicar mensagens.
  client.manager.on("queueEnd", async (player) => {
    const channel = client.channels.cache.get(player.textChannelId);
    if (channel?.isTextBased()) {
      const embed = createEmbed({
        client,
        title: "Fila finalizada",
        description: "Todas as músicas foram reproduzidas. A sessão de áudio foi encerrada.",
        color: COLORS.neutral,
        footer: "BRASIL RP • PLAYER DE MÚSICA"
      });
      await channel.send({ embeds: [embed] }).catch((error) => {
        console.warn("[MÚSICA] Não foi possível anunciar o fim da fila:", error?.code || error?.name || "Error");
      });
    }
    try {
      await Promise.resolve(player.destroy());
    } catch (error) {
      console.warn("[MÚSICA] Não foi possível encerrar o player:", error?.code || error?.name || "Error");
    }
  });
};
