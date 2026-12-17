"use strict";
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require("discord.js");
const { setData } = require("../../Events/Client/dbManager");
const { createEmbed, COLORS } = require("../../utils/ui");
module.exports = {
  data: new SlashCommandBuilder().setName("configurar-registros").setDescription("Configure o canal de registros do servidor.")
    .addChannelOption((option) => option.setName("canal").setDescription("Canal de texto onde os registros serão enviados.").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction, client) {
    const channel = interaction.options.getChannel("canal");
    setData("logs", interaction.guild.id, { logChannelId: channel.id });
    const embed = createEmbed({
      client,
      title: "Canal de registros configurado",
      description: "Os registros do servidor serão encaminhados para " + channel + ".",
      color: COLORS.success,
      fields: [
        { name: "CANAL", value: channel.toString(), inline: true },
        { name: "ESTADO", value: "🟢 Ativo", inline: true }
      ],
      footer: "BRASIL RP • CONFIGURAÇÕES"
    });
    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }
};
