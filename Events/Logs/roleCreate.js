"use strict";
const { EmbedBuilder, AuditLogEvent } = require("discord.js");
const { getData } = require("../Client/dbManager");
const antiRaid = require("../../handlers/antiRaid");
module.exports = {
  name: "roleCreate",
  once: false,
  async execute(role) {
    await antiRaid.handleAuditAction(role.guild, "roleCreate", role.id);
    const config = getData("logs", role.guild.id);
    if (!config?.logChannelId) return;
    const logChannel = role.guild.channels.cache.get(config.logChannelId);
    if (!logChannel?.isTextBased()) return;
    const logs = await role.guild.fetchAuditLogs({ limit: 10, type: AuditLogEvent.RoleCreate }).catch(() => null);
    const now = Date.now();
    const entry = logs?.entries.find((item) => {
      const targetId = item.target?.id || item.targetId;
      const age = now - item.createdTimestamp;
      return targetId === role.id && age >= 0 && age <= 10000;
    });
    const executor = entry?.executor ? "<@" + entry.executor.id + ">" : "Não identificado";
    const embed = new EmbedBuilder().setTitle("Cargo criado")
      .setDescription("Novo cargo: **" + role.name + "**")
      .addFields(
        { name: "Criado por", value: executor, inline: true },
        { name: "Cor", value: "#" + role.color.toString(16).padStart(6, "0"), inline: true },
        { name: "Posição", value: String(role.position), inline: true }
      ).setColor(role.color || 0x16A34A).setTimestamp();
    logChannel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  }
};