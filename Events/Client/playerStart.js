"use strict";
const { createEmbed, COLORS } = require("../../utils/ui");
module.exports = (client) => {
  if (!client.manager) return;

  // Persiste reprodução única para players novos, retomados e faixas seguintes.
  const enforceSinglePlay = (player) => {
    if (!player || player.destroyed) return;
    if (typeof player.setAutoPlay === "function") player.setAutoPlay(false);
    else player.autoPlay = false;
    if (typeof player.setLoop === "function") player.setLoop("off");
    else player.loop = "off";
  };

  client.manager.on("playerCreate", enforceSinglePlay);
  client.manager.on("playerResumed", enforceSinglePlay);
  client.manager.on("trackStart", enforceSinglePlay);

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
