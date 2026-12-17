"use strict";
const { createEmbed, COLORS } = require("../../utils/ui");
module.exports = {
  name: "guildCreate",
  async execute(guild, client) {
    const ALLOWED_GUILD_ID = "1553816565223530606";
    if (guild.id !== ALLOWED_GUILD_ID) {
      console.warn("[GUILD] Entrada não autorizada detectada. Saindo imediatamente.");
      try {
        await guild.leave();
      } catch (error) {
        console.error("[GUILD] Falha ao sair do servidor não autorizado:", error?.code || error?.name || "Error");
      }
      return;
    }
    const channelId = process.env.LOGS_CHANNEL_ID;
    if (!channelId) return;
    let ownerTag = "Não identificado";
    try {
      const owner = await guild.fetchOwner();
      ownerTag = owner.user.tag;
    } catch (error) {
      console.warn("[GUILD] Não foi possível consultar o proprietário:", error?.code || error?.name || "Error");
    }
    const embed = createEmbed({
      client,
      title: "Brasil RP conectado ao servidor",
      description: "A conexão com a comunidade oficial foi estabelecida.",
      color: COLORS.success,
      thumbnail: guild.iconURL({ extension: "png", size: 256 }) || null,
      fields: [
        { name: "SERVIDOR", value: guild.name || "Sem nome", inline: true },
        { name: "IDENTIFICADOR", value: guild.id, inline: true },
        { name: "MEMBROS", value: String(guild.memberCount ?? 0), inline: true },
        { name: "PROPRIETÁRIO", value: ownerTag, inline: true }
      ],
      footer: "BRASIL RP • MONITORAMENTO"
    });
    const channel = await client.channels.fetch(channelId).catch(() => null);
    if (channel?.isTextBased()) {
      await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch((error) => {
        console.warn("[GUILD] Não foi possível enviar o registro de entrada:", error?.code || error?.name || "Error");
      });
    }
  }
};
