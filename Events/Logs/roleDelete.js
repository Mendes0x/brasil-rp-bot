"use strict";
const { EmbedBuilder, AuditLogEvent } = require("discord.js");
const { getData } = require("../Client/dbManager");
const antiRaid = require("../../handlers/antiRaid");

module.exports = {
  name: "roleDelete",
  once: false,
  async execute(role) {
    await antiRaid.handleAuditAction(role.guild, "roleDelete", role.id);
    const config = getData("logs", role.guild.id);
    if (!config?.logChannelId) return;
    const logChannel = role.guild.channels.cache.get(config.logChannelId);
    if (!logChannel) return;
    const fetchedLogs = await role.guild.fetchAuditLogs({ limit: 1, type: AuditLogEvent.RoleDelete }).catch(() => null);
    const logEntry = fetchedLogs?.entries.first();
    const executor = logEntry?.executor ? "<@" + logEntry.executor.id + ">" : "Não identificado";
    const embed = new EmbedBuilder()
      .setTitle("Cargo excluído")
      .setDescription("O cargo **" + role.name + "** foi removido.")
      .addFields({ name: "Excluído por", value: executor, inline: true })
      .setColor(0xDC2626).setTimestamp();
    logChannel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  },
};
