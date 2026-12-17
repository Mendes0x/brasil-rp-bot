const { EmbedBuilder } = require("discord.js");

module.exports = {
  name: "guildCreate",
  async execute(guild, client) {
    const channelId = process.env.LOGS_CHANNEL_ID;
    if (!channelId) return;

    let ownerTag = "Não identificado";
    try {
      const owner = await guild.fetchOwner();
      ownerTag = owner.user.tag;
    } catch (error) {
      console.warn("[GUILD] Não foi possível consultar o proprietário:", error.message);
    }

    const embed = new EmbedBuilder()
      .setTitle("Bot adicionado a um servidor")
      .addFields(
        { name: "Servidor", value: guild.name || "Sem nome", inline: true },
        { name: "ID", value: guild.id, inline: true },
        { name: "Membros", value: String(guild.memberCount ?? 0), inline: true },
        { name: "Proprietário", value: ownerTag, inline: true },
      )
      .setThumbnail(guild.iconURL({ size: 256 }) || null)
      .setColor(0x57F287)
      .setTimestamp();

    const channel = await client.channels.fetch(channelId).catch(() => null);
    if (channel?.isTextBased()) {
      await channel.send({ embeds: [embed] }).catch((error) => {
        console.warn("[GUILD] Não foi possível enviar o registro de entrada:", error.message);
      });
    }
  },
};
