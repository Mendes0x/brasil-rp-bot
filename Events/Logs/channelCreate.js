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
    if (!logChannel?.isTextBased()) return;
    const logs = await channel.guild.fetchAuditLogs({ limit: 10, type: AuditLogEvent.ChannelCreate }).catch(() => null);
    const now = Date.now();
    const entry = logs?.entries.find((item) => {
      const targetId = item.target?.id || item.targetId;
      const age = now - item.createdTimestamp;
      return targetId === channel.id && age >= 0 && age <= 10000;
    });
    const executor = entry?.executor ? "<@" + entry.executor.id + ">" : "Não identificado";
    const embed = new EmbedBuilder().setTitle("Canal criado")
      .setDescription("Canal criado: **" + channel.name + "**")
      .addFields({ name: "Criado por", value: executor, inline: true }, { name: "Canal", value: channel.toString(), inline: true })
      .setColor(0x16A34A).setTimestamp();
    logChannel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  }
};