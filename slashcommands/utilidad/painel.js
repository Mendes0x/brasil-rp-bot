"use strict";
const { SlashCommandBuilder, InteractionContextType, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require("discord.js");
const { createEmbed, COLORS, formatDuration, formatLatency } = require("../../utils/ui");
const SITE_ORIGIN = "https://brasil-rp.brasilrp.workers.dev";
module.exports = {
  data: new SlashCommandBuilder().setName("painel").setDescription("Abra a central digital e consulte o estado do Brasil RP.").setContexts(InteractionContextType.Guild),
  async execute(interaction, client) {
    const guild = interaction.guild;
    const online = client.ws.status === 0;
    const embed = createEmbed({
      client,
      title: "Central digital do Brasil RP",
      description: "Acompanhe os serviços do bot e acesse os canais oficiais do projeto.\n\nUse os atalhos abaixo para consultar o portal e acompanhar as publicações do governo.",
      color: online ? COLORS.primary : COLORS.warning,
      thumbnail: client.user.displayAvatarURL({ extension: "png", size: 256 }),
      fields: [
        { name: "ESTADO DO SISTEMA", value: online ? "🟢 Operacional" : "🟠 Reconectando", inline: true },
        { name: "LATÊNCIA", value: formatLatency(client.ws.ping), inline: true },
        { name: "COMUNIDADE", value: (guild.memberCount || 0).toLocaleString("pt-BR") + " membros", inline: true },
        { name: "COMANDOS DISPONÍVEIS", value: String(client.slashCommands?.size || 0), inline: true },
        { name: "TEMPO ATIVO", value: formatDuration(client.uptime || 0), inline: true },
        { name: "PORTAL", value: "[brasil-rp.brasilrp.workers.dev](" + SITE_ORIGIN + ")", inline: true }
      ],
      footer: "BRASIL RP • CENTRAL DE SERVIÇOS"
    });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel("Portal oficial").setStyle(ButtonStyle.Link).setURL(SITE_ORIGIN),
      new ButtonBuilder().setLabel("Notícias e comunicados").setStyle(ButtonStyle.Link).setURL(SITE_ORIGIN + "/noticias/")
    );
    await interaction.reply({ embeds: [embed], components: [row], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  }
};
