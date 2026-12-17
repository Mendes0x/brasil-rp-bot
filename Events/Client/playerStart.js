const { EmbedBuilder } = require("discord.js");

module.exports = (client) => {
  if (!client.manager) return;

  // O comando /tocar já confirma a faixa em um embed.
  // Não enviar outro embed em trackStart para evitar notificações duplicadas.
  client.manager.on("queueEnd", async (player) => {
    const channel = client.channels.cache.get(player.textChannelId);

    if (channel?.isTextBased()) {
      const embed = new EmbedBuilder()
        .setColor(0x57F287)
        .setTitle("Fila finalizada")
        .setDescription("Não há mais músicas na fila. Saí do canal de voz.")
        .setFooter({ text: "Brasil RP • Música" })
        .setTimestamp();

      await channel.send({ embeds: [embed] }).catch((error) => {
        console.warn("[MÚSICA] Não foi possível anunciar o fim da fila:", error.message);
      });
    }

    try {
      await Promise.resolve(player.destroy());
    } catch (error) {
      console.warn("[MÚSICA] Não foi possível encerrar o player:", error.message);
    }
  });
};
