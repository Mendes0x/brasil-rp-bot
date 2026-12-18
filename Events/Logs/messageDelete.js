const { EmbedBuilder, AuditLogEvent } = require("discord.js");
const { getData } = require("../Client/dbManager");

module.exports = {
  name: "messageDelete",
  async execute(message) {
    if (!message.guild) return;
    if (message.partial) await message.fetch().catch(() => null);
    if (!message.author || message.author.bot) return;

    const config = getData("logs", message.guild.id);
    if (!config?.logChannelId) return;

    const logChannel = message.guild.channels.cache.get(config.logChannelId);
    if (!logChannel?.isTextBased()) return;

    const fetchedLogs = await message.guild.fetchAuditLogs({
      limit: 10,
      type: AuditLogEvent.MessageDelete,
    }).catch(() => null);
    const now = Date.now();
    const logEntry = fetchedLogs?.entries.find((entry) => {
      const targetId = entry.target?.id || entry.targetId;
      const age = now - entry.createdTimestamp;
      const auditChannelId = entry.extra?.channel?.id;
      return targetId === message.author.id &&
        age >= 0 && age <= 5000 &&
        (!auditChannelId || auditChannelId === message.channelId);
    });
    const executor = logEntry?.executor?.tag || "Não identificado";

    const content = (message.content || "Sem texto").slice(0, 1024);
    const images = message.attachments.filter((attachment) => attachment.contentType?.startsWith("image/"));
    const embed = new EmbedBuilder()
      .setTitle("Mensagem excluída")
      .addFields(
        { name: "Usuário", value: `${message.author.tag} (${message.author.id})`, inline: true },
        { name: "Canal", value: `${message.channel}`, inline: true },
        { name: "Excluída por", value: executor, inline: true },
        { name: "Conteúdo", value: content },
      )
      .setColor(0xED4245)
      .setTimestamp();

    if (images.size > 0) embed.setImage(images.first().url);
    await logChannel.send({ embeds: [embed] }).catch((error) => {
      console.warn("[LOGS] Não foi possível registrar mensagem excluída:", error.message);
    });
  },
};
