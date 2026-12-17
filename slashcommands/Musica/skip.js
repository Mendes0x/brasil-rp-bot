"use strict";
const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const { createEmbed, COLORS } = require("../../utils/ui");
module.exports = {
  data: new SlashCommandBuilder().setName("pular").setDescription("Pule a música atual."),
  async execute(interaction, client) {
    const player = client.manager?.players.get(interaction.guildId);
    const reply = (title, description, color = COLORS.primary, ephemeral = false) =>
      interaction.reply({ embeds: [createEmbed({ client, title, description, color, footer: "BRASIL RP • MÚSICA" })], flags: ephemeral ? MessageFlags.Ephemeral : undefined });
    if (!player || !player.current) return reply("Nenhuma música em reprodução", "Não há uma faixa para pular.", COLORS.warning, true);
    const botChannelId = interaction.guild.members.me.voice.channelId;
    if (!interaction.member.voice.channel || interaction.member.voice.channelId !== botChannelId) return reply("Canal de voz diferente", "Entre no mesmo canal de voz que eu para controlar a reprodução.", COLORS.warning, true);
    await player.skip();
    return reply("Faixa pulada", "A reprodução avançou para a próxima música da fila.");
  }
};
