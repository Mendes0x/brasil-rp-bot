"use strict";
const { SlashCommandBuilder } = require("discord.js");
const { createEmbed, COLORS, formatLatency } = require("../../utils/ui");
module.exports = {
  data: new SlashCommandBuilder().setName("ping").setDescription("Consulte a latência e a conexão do bot."),
  async execute(interaction, client) {
    const responseTime = Date.now() - interaction.createdTimestamp;
    const websocketTime = client.ws.ping;
    const healthy = Number.isFinite(websocketTime) && websocketTime >= 0 && websocketTime < 300;
    const embed = createEmbed({
      client,
      title: "Diagnóstico de conexão",
      description: "Medição atual da comunicação entre o bot e o Discord.",
      color: healthy ? COLORS.success : COLORS.warning,
      fields: [
        { name: "RESPOSTA DO BOT", value: formatLatency(responseTime), inline: true },
        { name: "GATEWAY DO DISCORD", value: formatLatency(websocketTime), inline: true },
        { name: "ESTADO", value: healthy ? "🟢 Estável" : "🟠 Instável ou reconectando", inline: false }
      ],
      footer: "BRASIL RP • DIAGNÓSTICO"
    });
    await interaction.reply({ embeds: [embed] });
  }
};
