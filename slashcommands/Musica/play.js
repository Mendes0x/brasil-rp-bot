const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");

const COLORS = {
  success: 0x5865F2,
  error: 0xED4245,
  warning: 0xFEE75C,
};

function createEmbed(title, description, color = COLORS.success) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setFooter({ text: "Brasil RP • Música" })
    .setTimestamp();
}

function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return "Desconhecida";
  const totalSeconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("tocar")
    .setDescription("Toque uma música ou adicione-a à fila.")
    .addStringOption((option) =>
      option
        .setName("musica")
        .setDescription("Digite o nome da música ou cole o link.")
        .setRequired(true),
    ),

  async execute(interaction, client) {
    const voiceChannel = interaction.member.voice.channel;
    const query = interaction.options.getString("musica");

    if (!voiceChannel) {
      return interaction.reply({
        embeds: [
          createEmbed(
            "Entre em um canal de voz",
            "Você precisa estar conectado a um canal de voz para pedir uma música.",
            COLORS.warning,
          ),
        ],
      });
    }

    const botChannel = interaction.guild.members.me.voice.channel;

    if (botChannel && botChannel.id !== voiceChannel.id) {
      return interaction.reply({
        embeds: [
          createEmbed(
            "Estou em outro canal",
            `Já estou reproduzindo música em **${botChannel.name}**. Entre nesse canal para adicionar músicas à fila.`,
            COLORS.warning,
          ),
        ],
      });
    }

    await interaction.deferReply();

    try {
      const result = await client.manager.search({
        query,
        requester: interaction.user,
      });

      if (!result?.tracks?.length) {
        return interaction.editReply({
          embeds: [
            createEmbed(
              "Nenhum resultado encontrado",
              "Não encontrei essa música. Tente pesquisar por outro nome ou enviar um link válido.",
              COLORS.warning,
            ),
          ],
        });
      }

      const track = result.tracks[0];
      let player = client.manager.players.get(interaction.guildId);

      if (!player) {
        player = client.manager.players.create({
          guildId: interaction.guildId,
          voiceChannelId: voiceChannel.id,
          textChannelId: interaction.channelId,
          autoPlay: false,
          selfDeaf: true,
          volume: 100,
        });

        await player.connect();
      }

      player.queue.add(track);

      const startsNow = !player.playing && !player.paused;
      if (startsNow) {
        await player.play();
      }

      const title = track.title || "Faixa sem título";
      const trackUrl = track.url || track.uri;
      const linkedTitle = trackUrl ? `[${title}](${trackUrl})` : `**${title}**`;
      const embed = createEmbed(
        startsNow ? "Tocando agora" : "Adicionado à fila",
        `🎵 ${linkedTitle}`,
      )
        .addFields(
          { name: "Artista", value: track.author || "Desconhecido", inline: true },
          { name: "Duração", value: formatDuration(track.duration), inline: true },
          { name: "Solicitado por", value: interaction.user.toString(), inline: true },
        );

      if (track.thumbnail || track.artworkUrl) {
        embed.setThumbnail(track.thumbnail || track.artworkUrl);
      }

      return interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error("[MÚSICA] Erro no comando /tocar:", error);

      const message = String(error?.message || error);
      if (message.includes("No available nodes for searching")) {
        return interaction.editReply({
          embeds: [
            createEmbed(
              "Serviço de música indisponível",
              "Os servidores de áudio estão reconectando. Tente novamente em alguns instantes.",
              COLORS.warning,
            ),
          ],
        });
      }

      return interaction.editReply({
        embeds: [
          createEmbed(
            "Não foi possível tocar essa música",
            "Ocorreu um erro ao pesquisar ou iniciar a reprodução. Tente novamente.",
            COLORS.error,
          ),
        ],
      });
    }
  },
};
