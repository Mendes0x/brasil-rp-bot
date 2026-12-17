"use strict";
const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const { createEmbed, COLORS } = require("../../utils/ui");
module.exports = {
  data: new SlashCommandBuilder().setName("sair").setDescription("Saia do canal de voz."),
  async execute(interaction, client) {
    const player = client.manager?.players.get(interaction.guildId);
    const reply = (title, description, color = COLORS.primary, ephemeral = false) =>
      interaction.reply({ embeds: [createEmbed({ client, title, description, color, footer: "BRASIL RP • MÚSICA" })], flags: ephemeral ? MessageFlags.Ephemeral : undefined });
    if (!player) return reply("Nenhuma sessão ativa", "Peça uma música primeiro ou verifique se já existe uma sessão ativa.", COLORS.warning, true);
    const botChannelId = interaction.guild.members.me.voice.channelId;
    if (!interaction.member.voice.channel || interaction.member.voice.channelId !== botChannelId) return reply("Canal de voz diferente", "Você precisa estar no mesmo canal de voz que eu.", COLORS.warning, true);
    await player.destroy();
    return reply("Sessão encerrada", "Saí do canal de voz e encerrei a fila de músicas.");
  }
};
