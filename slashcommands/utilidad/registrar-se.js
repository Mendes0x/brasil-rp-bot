"use strict";
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, InteractionContextType, MessageFlags } = require("discord.js");
const { createEmbed, COLORS } = require("../../utils/ui");
const ALLOWED_GUILD_ID = "1553816565223530606";
module.exports = {
  data: new SlashCommandBuilder().setName("registrar-se").setDescription("Publica o painel para criar uma cidadania pelo Discord.")
    .setContexts(InteractionContextType.Guild).setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  async execute(interaction, client) {
    if (!interaction.inGuild() || interaction.guildId !== ALLOWED_GUILD_ID) {
      return interaction.reply({ content: "Este comando só pode ser utilizado no servidor oficial do Brasil RP.", flags: MessageFlags.Ephemeral });
    }
    if (!interaction.channel || typeof interaction.channel.send !== "function") {
      return interaction.reply({ content: "Não consigo publicar o painel neste canal.", flags: MessageFlags.Ephemeral });
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const embed = createEmbed({
      client,
      title: "Sua cidadania começa aqui",
      description: "Faça seu cadastro no Brasil RP diretamente pelo Discord.\n\n**O formulário solicitará:**\n✉️ E-mail para vincular à cidadania\n🪪 Nome completo do personagem\n🔐 Senha e confirmação\n\nApós a conclusão, você receberá um acesso individual para abrir a Área do Cidadão já conectado.",
      color: COLORS.primary,
      thumbnail: interaction.guild.iconURL({ extension: "png", size: 256 }) || client.user.displayAvatarURL(),
      footer: "BRASIL RP • PORTAL DA REPÚBLICA"
    });
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder()
      .setCustomId("br_register_open").setLabel("Criar minha cidadania").setEmoji("🪪").setStyle(ButtonStyle.Primary));
    await interaction.channel.send({ embeds: [embed], components: [row], allowedMentions: { parse: [] } });
    await interaction.editReply({ content: "Painel de cidadania publicado em " + interaction.channel + "." });
  }
};
