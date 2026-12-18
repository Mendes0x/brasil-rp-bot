"use strict";
const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");

const OWNER_ID = process.env.OWNER_ID;
const ALLOWED_GUILD_ID = "1553816565223530606";
const RAGE_GIF_URL = "https://media1.tenor.com/m/VdqIs2u6XjMAAAAd/anime-milim.gif";

module.exports = {
  data: new SlashCommandBuilder()
    .setName("mandar")
    .setDescription("Publique um comunicado oficial de segurança.")
    .addSubcommand((sub) =>
      sub
        .setName("ultimato")
        .setDescription("Publique o ultimato oficial contra raids no canal atual.")
    ),

  async execute(interaction) {
    if (!OWNER_ID || interaction.user.id !== OWNER_ID) {
      return interaction.reply({
        content: "🔒 **Acesso negado.** Este ultimato só pode ser publicado pelo proprietário do bot.",
        flags: MessageFlags.Ephemeral
      });
    }

    if (!interaction.inGuild() || interaction.guildId !== ALLOWED_GUILD_ID) {
      return interaction.reply({
        content: "Este comunicado só pode ser publicado no servidor oficial do Brasil RP.",
        flags: MessageFlags.Ephemeral
      });
    }

    const channel = interaction.channel;
    if (!channel?.isTextBased() || typeof channel.send !== "function") {
      return interaction.reply({
        content: "Não é possível publicar o ultimato neste tipo de canal.",
        flags: MessageFlags.Ephemeral
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const embed = new EmbedBuilder()
      .setColor(0xB91C1C)
      .setAuthor({
        name: "BRASIL RP • COMUNICADO OFICIAL DE SEGURANÇA",
        iconURL: interaction.client.user.displayAvatarURL()
      })
      .setTitle("🚨 ULTIMATO OFICIAL — NÃO HAVERÁ SEGUNDA ADVERTÊNCIA")
      .setDescription([
        "O **Brasil RP está em alerta máximo** e suas defesas estão reforçadas.",
        "",
        "Qualquer tentativa de **raid, invasão coordenada, spam em massa, uso de bots não autorizados, destruição de canais ou cargos ou abuso de permissões** será tratada como um ataque deliberado ao servidor.",
        "",
        "**Quem participar será identificado pelos registros disponíveis e BANIDO do Brasil RP.** As evidências serão preservadas e encaminhadas ao Discord quando aplicável.",
        "",
        "**Não tente invadir. Não teste os limites da segurança. Não haverá segunda advertência.**"
      ].join("\n"))
      .setImage(RAGE_GIF_URL)
      .setFooter({ text: "BRASIL RP • SEGURANÇA, INTEGRIDADE E MODERAÇÃO" })
      .setTimestamp();

    try {
      await channel.send({
        embeds: [embed],
        allowedMentions: { parse: [] }
      });
      return interaction.editReply({
        content: "✅ Ultimato oficial publicado em <#" + channel.id + ">."
      });
    } catch (error) {
      console.error("[ULTIMATO] Falha ao publicar o comunicado:", error?.code || error?.name || "Error");
      return interaction.editReply({
        content: "Não foi possível publicar o ultimato. Verifique se o bot pode enviar mensagens e incorporar links neste canal."
      });
    }
  }
};
