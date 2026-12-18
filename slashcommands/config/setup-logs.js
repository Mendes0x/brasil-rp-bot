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
    const botMember = interaction.guild.members.me || await interaction.guild.members.fetchMe().catch(() => null);
    if (!botMember) {
      return interaction.reply({ content: "Não consegui verificar as permissões do bot. Tente novamente.", flags: MessageFlags.Ephemeral });
    }
    const permissions = channel.permissionsFor(botMember);
    const required = [
      [PermissionFlagsBits.ViewChannel, "Ver canal"],
      [PermissionFlagsBits.SendMessages, "Enviar mensagens"],
      [PermissionFlagsBits.EmbedLinks, "Incorporar links"]
    ];
    const missing = required.filter(([permission]) => !permissions?.has(permission)).map(([, label]) => label);
    if (missing.length) {
      return interaction.reply({
        content: "Não posso usar esse canal para registros. Conceda ao bot: **" + missing.join(", ") + "**.",
        flags: MessageFlags.Ephemeral
      });
    }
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
