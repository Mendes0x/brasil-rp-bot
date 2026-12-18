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
    if (!logChannel) return;
    const fetchedLogs = await channel.guild.fetchAuditLogs({ limit: 1, type: AuditLogEvent.ChannelDelete }).catch(() => null);
    const logEntry = fetchedLogs?.entries.first();
    const executor = logEntry?.executor ? "<@" + logEntry.executor.id + ">" : "Não identificado";
    const embed = new EmbedBuilder()
      .setTitle("Canal excluído")
      .setDescription("Um canal foi removido do servidor.")
      .addFields({ name: "Excluído por", value: executor, inline: true }, { name: "ID do canal", value: channel.id, inline: true })
      .setColor(0xDC2626).setTimestamp();
    logChannel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  },
};
