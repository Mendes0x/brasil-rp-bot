const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
function response(title, description, color = 0x5865F2) { return new EmbedBuilder().setColor(color).setTitle(title).setDescription(description).setFooter({ text: "Brasil RP • Música" }).setTimestamp(); }
module.exports = {
  data: new SlashCommandBuilder().setName("sair").setDescription("Saia do canal de voz."),
  async execute(interaction, client) {
    const player = client.manager?.players.get(interaction.guildId);
    if (!player) return interaction.reply({ embeds: [response("Não estou em um canal de voz", "Peça uma música primeiro ou verifique se já existe uma sessão ativa.", 0xFEE75C)] });
    const botChannelId = interaction.guild.members.me.voice.channelId;
    if (!interaction.member.voice.channel || interaction.member.voice.channelId !== botChannelId) return interaction.reply({ embeds: [response("Canal de voz incorreto", "Você precisa estar no mesmo canal de voz que eu.", 0xFEE75C)] });
    await player.destroy();
    return interaction.reply({ embeds: [response("Desconectado", "Saí do canal de voz e encerrei a sessão de música.")] });
  },
};
