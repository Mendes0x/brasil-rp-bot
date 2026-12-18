"use strict";
const { EmbedBuilder, AuditLogEvent } = require("discord.js");
const { getData } = require("../Client/dbManager");
const antiRaid = require("../../handlers/antiRaid");
module.exports = {
  name: "channelDelete",
  once: false,
  async execute(channel) {
    if (!channel.guild) return;
    await antiRaid.handleAuditAction(channel.guild, "channelDelete", channel.id);
    const config = getData("logs", channel.guild.id);
    if (!config?.logChannelId) return;
    const logChannel = channel.guild.channels.cache.get(config.logChannelId);
    if (!logChannel?.isTextBased()) return;
    const logs = await channel.guild.fetchAuditLogs({ limit: 10, type: AuditLogEvent.ChannelDelete }).catch(() => null);
    const now = Date.now();
    const entry = logs?.entries.find((item) => {
      const targetId = item.target?.id || item.targetId;
      const age = now - item.createdTimestamp;
      return targetId === channel.id && age >= 0 && age <= 10000;
    });
    const executor = entry?.executor ? "<@" + entry.executor.id + ">" : "Não identificado";
    const embed = new EmbedBuilder().setTitle("Canal excluído")
      .setDescription("Um canal foi removido do servidor.")
      .addFields({ name: "Excluído por", value: executor, inline: true }, { name: "ID do canal", value: channel.id, inline: true })
      .setColor(0xDC2626).setTimestamp();
    logChannel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  }
};