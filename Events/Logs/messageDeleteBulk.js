const { EmbedBuilder } = require("discord.js");
const { getData } = require("../Client/dbManager");

module.exports = {
  name: "messageDeleteBulk",
  async execute(messages) {
    const firstMessage = messages.first();
    const guild = firstMessage?.guild;
    if (!guild) return;

    const config = getData("logs", guild.id);
    if (!config?.logChannelId) return;

    const logChannel = guild.channels.cache.get(config.logChannelId);
    if (!logChannel?.isTextBased()) return;

    const embed = new EmbedBuilder()
      .setTitle("Exclusão em massa")
      .setDescription(`${messages.size} mensagens foram excluídas de ${firstMessage.channel}.`)
      .setColor(0xFEE75C)
      .setTimestamp();

    await logChannel.send({ embeds: [embed] }).catch((error) => {
      console.warn("[LOGS] Não foi possível registrar exclusão em massa:", error.message);
    });
  },
};
