"use strict";
const { EmbedBuilder, AuditLogEvent } = require("discord.js");
const { getData } = require("../Client/dbManager");

module.exports = {
  name: "channelUpdate",
  once: false,
  async execute(oldChannel, newChannel) {
    const guild = newChannel.guild;
    if (!guild || oldChannel.name === newChannel.name) return;

    const config = getData("logs", guild.id);
    if (!config?.logChannelId) return;
    const logChannel = guild.channels.cache.get(config.logChannelId);
    if (!logChannel?.isTextBased()) return;

    const fetchedLogs = await guild.fetchAuditLogs({
      limit: 10,
      type: AuditLogEvent.ChannelUpdate,
    }).catch(() => null);
    const now = Date.now();
    const entry = fetchedLogs?.entries.find((item) => {
      const targetId = item.target?.id || item.targetId;
      const age = now - item.createdTimestamp;
      return targetId === newChannel.id && age >= 0 && age <= 10000;
    });
    const executor = entry?.executor ? "<@" + entry.executor.id + ">" : "Não identificado";

    const embed = new EmbedBuilder()
      .setTitle("Canal atualizado")
      .addFields(
        { name: "Editado por", value: executor, inline: false },
        { name: "Nome anterior", value: String(oldChannel.name || "Sem nome"), inline: true },
        { name: "Novo nome", value: String(newChannel.name || "Sem nome"), inline: true },
      )
      .setColor(0xF59E0B)
      .setTimestamp();

    await logChannel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch((error) => {
      console.warn("[LOGS] Não foi possível registrar atualização de canal:", error?.code || error?.name || "Error");
    });
  },
};
