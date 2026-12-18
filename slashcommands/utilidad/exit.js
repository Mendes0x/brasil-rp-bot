"use strict";
const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const { createEmbed, COLORS } = require("../../utils/ui");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("sair-servidor")
    .setDescription("Faça o bot sair de um servidor.")
    .addStringOption((option) =>
      option.setName("servidor").setDescription("ID do servidor.").setRequired(true)
    ),
  async execute(interaction, client) {
    const id = interaction.options.getString("servidor");

    if (interaction.user.id !== process.env.OWNER_ID) {
      return interaction.reply({
        embeds: [createEmbed({
          client,
          title: "Acesso restrito",
          description: "Este comando é exclusivo do responsável pelo bot.",
          color: COLORS.danger,
          footer: "BRASIL RP • ADMINISTRAÇÃO"
        })],
        flags: MessageFlags.Ephemeral
      });
    }

    const ALLOWED_GUILD_ID = "1553816565223530606";
    if (id === ALLOWED_GUILD_ID) {
      return interaction.reply({
        embeds: [createEmbed({
          client,
          title: "Ação bloqueada",
          description: "O Brasil RP é o servidor oficial vinculado ao bot e não pode ser desconectado por este comando.",
          color: COLORS.warning,
          footer: "BRASIL RP • ADMINISTRAÇÃO"
        })],
        flags: MessageFlags.Ephemeral
      });
    }

    const guild = client.guilds.cache.get(id);
    if (!guild) {
      return interaction.reply({
        embeds: [createEmbed({
          client,
          title: "Servidor não encontrado",
          description: "Não encontrei esse servidor entre as conexões atuais do bot.",
          color: COLORS.warning,
          footer: "BRASIL RP • ADMINISTRAÇÃO"
        })],
        flags: MessageFlags.Ephemeral
      });
    }

    await guild.leave();
    return interaction.reply({
      embeds: [createEmbed({
        client,
        title: "Desconexão concluída",
        description: "O bot saiu do servidor **" + guild.name + "**.",
        color: COLORS.success,
        footer: "BRASIL RP • ADMINISTRAÇÃO"
      })],
      flags: MessageFlags.Ephemeral
    });
  }
};
