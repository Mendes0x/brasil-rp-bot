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
    if (!logChannel) return;
    const fetchedLogs = await role.guild.fetchAuditLogs({ limit: 1, type: AuditLogEvent.RoleCreate }).catch(() => null);
    const logEntry = fetchedLogs?.entries.first();
    const executor = logEntry?.executor ? "<@" + logEntry.executor.id + ">" : "Não identificado";
    const embed = new EmbedBuilder()
      .setTitle("Cargo criado")
      .setDescription("Novo cargo: **" + role.name + "**")
      .addFields(
        { name: "Criado por", value: executor, inline: true },
        { name: "Cor", value: "#" + role.color.toString(16).padStart(6, "0"), inline: true },
        { name: "Posição", value: String(role.position), inline: true }
      )
      .setColor(role.color || 0x16A34A)
      .setTimestamp();
    logChannel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  },
};
