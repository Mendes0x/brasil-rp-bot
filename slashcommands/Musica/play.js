"use strict";
const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const { createEmbed, COLORS, formatDuration } = require("../../utils/ui");
module.exports = {
  data: new SlashCommandBuilder().setName("tocar").setDescription("Toque uma música ou adicione-a à fila.")
    .addStringOption((option) => option.setName("musica").setDescription("Digite o nome da música ou cole o link.").setRequired(true)),
  async execute(interaction, client) {
    const voiceChannel = interaction.member.voice.channel;
    const query = interaction.options.getString("musica");
    if (!voiceChannel) {
      return interaction.reply({ embeds: [createEmbed({ client, title: "Conecte-se a um canal de voz", description: "Entre em um canal de voz antes de solicitar uma música.", color: COLORS.warning, footer: "BRASIL RP • MÚSICA" })], flags: MessageFlags.Ephemeral });
    }
    const botChannel = interaction.guild.members.me.voice.channel;
    if (botChannel && botChannel.id !== voiceChannel.id) {
      return interaction.reply({ embeds: [createEmbed({ client, title: "Já estou em outro canal", description: "Entre em **" + botChannel.name + "** para adicionar músicas à fila.", color: COLORS.warning, footer: "BRASIL RP • MÚSICA" })], flags: MessageFlags.Ephemeral });
    }
    await interaction.deferReply();
    try {
      const result = await client.manager.search({ query, requester: interaction.user });
      if (!result?.tracks?.length) {
        return interaction.editReply({ embeds: [createEmbed({ client, title: "Nenhum resultado encontrado", description: "Não encontrei essa música. Tente outro nome ou envie um link válido.", color: COLORS.warning, footer: "BRASIL RP • MÚSICA" })] });
      }
      const track = result.tracks[0];
      let player = client.manager.players.get(interaction.guildId);
      if (!player) {
        player = client.manager.players.create({ guildId: interaction.guildId, voiceChannelId: voiceChannel.id, textChannelId: interaction.channelId, autoPlay: false, selfDeaf: true, volume: 100 });
        await player.connect();
      }
      // Normaliza também players restaurados: nunca repetir faixa/fila nem
      // buscar automaticamente outras músicas após o fim da fila.
      if (typeof player.setAutoPlay === "function") player.setAutoPlay(false);
      else player.autoPlay = false;
      if (typeof player.setLoop === "function") player.setLoop("off");
      else player.loop = "off";

      player.queue.add(track);
      const startsNow = !player.playing && !player.paused;
      if (startsNow) await player.play();
      const title = track.title || "Faixa sem título";
      const trackUrl = track.url || track.uri;
      const embed = createEmbed({
        client,
        title: startsNow ? "Tocando agora" : "Adicionado à fila",
        description: trackUrl ? "[" + title + "](" + trackUrl + ")" : "**" + title + "**",
        color: COLORS.primary,
        thumbnail: track.thumbnail || track.artworkUrl || null,
        fields: [
          { name: "ARTISTA", value: track.author || "Desconhecido", inline: true },
          { name: "DURAÇÃO", value: formatDuration(track.duration), inline: true },
          { name: "SOLICITADO POR", value: interaction.user.toString(), inline: true },
          { name: "CANAL DE VOZ", value: voiceChannel.toString(), inline: false }
        ],
        footer: "BRASIL RP • PLAYER DE MÚSICA"
      });
      return interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error("[MÚSICA] Erro no comando /tocar:", error?.code || error?.name || "Error");
      const message = String(error?.message || error);
      if (message.includes("No available nodes for searching")) {
        return interaction.editReply({ embeds: [createEmbed({ client, title: "Serviço de áudio indisponível", description: "O servidor de música está reconectando. Tente novamente em instantes.", color: COLORS.warning, footer: "BRASIL RP • MÚSICA" })] });
      }
      return interaction.editReply({ embeds: [createEmbed({ client, title: "Não foi possível iniciar a música", description: "Ocorreu um erro ao pesquisar ou iniciar a reprodução. Tente novamente.", color: COLORS.danger, footer: "BRASIL RP • MÚSICA" })] });
    }
  }
};
