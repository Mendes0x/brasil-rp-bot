const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
function response(title, description, color = 0x5865F2) { return new EmbedBuilder().setColor(color).setTitle(title).setDescription(description).setFooter({ text: "Brasil RP • Música" }).setTimestamp(); }
module.exports = {
  data: new SlashCommandBuilder().setName("pausar").setDescription("Pause a música atual."),
  async execute(interaction, client) {
    const player = client.manager?.players.get(interaction.guildId);
    if (!player || !player.current) return interaction.reply({ embeds: [response("Nenhuma música em reprodução", "Não há uma música para pausar.", 0xFEE75C)] });
    const botChannelId = interaction.guild.members.me.voice.channelId;
    if (!interaction.member.voice.channel || interaction.member.voice.channelId !== botChannelId) return interaction.reply({ embeds: [response("Canal de voz incorreto", "Entre no mesmo canal de voz que eu para controlar a reprodução.", 0xFEE75C)] });
    if (player.paused) return interaction.reply({ embeds: [response("A música já está pausada", "Use /continuar para retomar a reprodução.", 0xFEE75C)] });
    await player.pause();
    return interaction.reply({ embeds: [response("Música pausada", "A reprodução foi pausada.")] });
  },
};
