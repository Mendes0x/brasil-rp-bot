const { EmbedBuilder } = require("discord.js");
const { getData } = require("../Client/dbManager");

module.exports = {
  name: "messageUpdate",
  async execute(oldMessage, newMessage) {
    if (!newMessage.guild) return;
    if (oldMessage.partial) await oldMessage.fetch().catch(() => null);
    if (newMessage.partial) await newMessage.fetch().catch(() => null);
    if (!newMessage.author || newMessage.author.bot) return;
    if (!oldMessage.content && !newMessage.content) return;
    if (oldMessage.content === newMessage.content) return;

    const config = getData("logs", newMessage.guild.id);
    if (!config?.logChannelId) return;

    const logChannel = newMessage.guild.channels.cache.get(config.logChannelId);
    if (!logChannel?.isTextBased()) return;

    const embed = new EmbedBuilder()
      .setTitle("Mensagem editada")
      .addFields(
        { name: "Usuário", value: `${newMessage.author.tag} (${newMessage.author.id})`, inline: true },
        { name: "Canal", value: `${newMessage.channel}`, inline: true },
        { name: "Antes", value: String(oldMessage.content || "Sem conteúdo").slice(0, 1024) },
        { name: "Depois", value: String(newMessage.content || "Sem conteúdo").slice(0, 1024) },
      )
      .setColor(0xFEE75C)
      .setTimestamp();

    await logChannel.send({ embeds: [embed] }).catch((error) => {
      console.warn("[LOGS] Não foi possível registrar mensagem editada:", error.message);
    });
  },
};
