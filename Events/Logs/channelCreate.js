"use strict";
const { EmbedBuilder, AuditLogEvent } = require("discord.js");
const { getData } = require("../Client/dbManager");
const antiRaid = require("../../handlers/antiRaid");

module.exports = {
  name: "channelCreate",
  once: false,
  async execute(channel) {
    if (!channel.guild) return;
    await antiRaid.handleAuditAction(channel.guild, "channelCreate", channel.id);

    const config = getData("logs", channel.guild.id);
    if (!config?.logChannelId) return;
    const logChannel = channel.guild.channels.cache.get(config.logChannelId);
    if (!logChannel) return;
    const fetchedLogs = await channel.guild.fetchAuditLogs({ limit: 1, type: AuditLogEvent.ChannelCreate }).catch(() => null);
    const logEntry = fetchedLogs?.entries.first();
    const executor = logEntry?.executor ? "<@" + logEntry.executor.id + ">" : "Não identificado";
    const embed = new EmbedBuilder()
      .setTitle("Canal criado")
      .setDescription("Canal criado: **" + channel.name + "**")
      .addFields({ name: "Criado por", value: executor, inline: true }, { name: "Canal", value: channel.toString(), inline: true })
      .setColor(0x16A34A)
      .setTimestamp();
    logChannel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  },
};
