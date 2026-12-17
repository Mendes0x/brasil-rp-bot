const { EmbedBuilder } = require("discord.js");

module.exports = {
  name: "guildDelete",
  async execute(guild, client) {
    const channelId = process.env.LOGS_CHANNEL_ID;
    if (!channelId) return;

    let ownerTag = "Não identificado";
    try {
      const owner = await guild.fetchOwner();
      ownerTag = owner.user.tag;
    } catch {}

    const embed = new EmbedBuilder()
      .setTitle("Bot removido de um servidor")
      .addFields(
        { name: "Servidor", value: guild.name || "Servidor indisponível", inline: true },
        { name: "ID", value: guild.id, inline: true },
        { name: "Proprietário", value: ownerTag, inline: true },
      )
      .setThumbnail(guild.iconURL({ size: 256 }) || null)
      .setColor(0xED4245)
      .setTimestamp();

    const channel = await client.channels.fetch(channelId).catch(() => null);
    if (channel?.isTextBased()) {
      await channel.send({ embeds: [embed] }).catch((error) => {
        console.warn("[GUILD] Não foi possível enviar o registro de saída:", error.message);
      });
    }
  },
};
