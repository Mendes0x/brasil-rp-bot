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
    if (!logChannel?.isTextBased()) return;
    const logs = await role.guild.fetchAuditLogs({ limit: 10, type: AuditLogEvent.RoleDelete }).catch(() => null);
    const now = Date.now();
    const entry = logs?.entries.find((item) => {
      const targetId = item.target?.id || item.targetId;
      const age = now - item.createdTimestamp;
      return targetId === role.id && age >= 0 && age <= 10000;
    });
    const executor = entry?.executor ? "<@" + entry.executor.id + ">" : "Não identificado";
    const embed = new EmbedBuilder().setTitle("Cargo excluído")
      .setDescription("O cargo **" + role.name + "** foi removido.")
      .addFields({ name: "Excluído por", value: executor, inline: true })
      .setColor(0xDC2626).setTimestamp();
    logChannel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  }
};