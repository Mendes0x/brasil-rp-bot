const { EmbedBuilder, AuditLogEvent } = require("discord.js");
const { getData } = require("../Client/dbManager");

module.exports = {
  name: "channelCreate",
  once: false,
  async execute(channel) {
    if (!channel.guild) return; // ignore DM channels

    const config = getData("logs", channel.guild.id);
    if (!config || !config.logChannelId) return; // no log channel configured for this guild

    const logChannel = channel.guild.channels.cache.get(config.logChannelId);
    if (!logChannel) return; // configured channel no longer exists

    const fetchedLogs = await channel.guild
      .fetchAuditLogs({
        limit: 1,
        type: AuditLogEvent.ChannelCreate,
      })
      .catch(() => null);

    const logEntry = fetchedLogs ? fetchedLogs.entries.first() : null;

    const executor = logEntry ? logEntry.executor : "Não identificado"; // who created the channel

    const embed = new EmbedBuilder()
      .setTitle("✅ Canal criado")
      .setDescription(`O canal foi criado: **${channel.name}**`)
      .addFields(
        { name: "Criado por", value: `${executor}`, inline: true },
        { name: "Menção", value: `${channel}`, inline: true },
      )
      .setColor("Green")
      .setTimestamp();

    logChannel.send({ embeds: [embed] }).catch(() => null); // send log, ignore if it fails
  },
};
