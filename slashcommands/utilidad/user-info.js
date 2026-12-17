"use strict";
const { SlashCommandBuilder, InteractionContextType, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { createEmbed, COLORS } = require("../../utils/ui");
module.exports = {
  data: new SlashCommandBuilder()
    .setName("info")
    .setDescription("Consulte informações de uma conta do Discord.")
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((command) => command.setName("usuario").setDescription("Exibe o perfil e os dados de um membro.")
      .addUserOption((option) => option.setName("alvo").setDescription("Pessoa que deseja consultar.").setRequired(false))),
  async execute(interaction, client) {
    const user = interaction.options.getUser("alvo") || interaction.user;
    await interaction.deferReply();
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    const createdAt = Math.floor(user.createdTimestamp / 1000);
    const joinedAt = member?.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;
    const roles = member ? member.roles.cache.filter((role) => role.id !== interaction.guild.id).sort((a, b) => b.position - a.position).map((role) => "<@&" + role.id + ">") : [];
    const roleText = !member ? "Membro não encontrado neste servidor." : roles.length
      ? roles.slice(0, 15).join(", ") + (roles.length > 15 ? "\nE mais " + (roles.length - 15) + " cargo(s)." : "")
      : "Nenhum cargo adicional.";
    const avatar = user.displayAvatarURL({ extension: "png", size: 1024 });
    const embed = createEmbed({
      client,
      title: "Perfil do Discord",
      description: "**" + user.username + "**" + (member?.nickname ? " • " + member.nickname : "") + "\n" + (user.bot ? "Conta de aplicação / bot." : "Conta de usuário."),
      color: COLORS.primary,
      thumbnail: avatar,
      fields: [
        { name: "IDENTIFICAÇÃO", value: user.id, inline: false },
        { name: "CONTA CRIADA", value: "<t:" + createdAt + ":D>\n<t:" + createdAt + ":R>", inline: true },
        { name: "ENTRADA NO SERVIDOR", value: joinedAt ? "<t:" + joinedAt + ":D>\n<t:" + joinedAt + ":R>" : "Não está no servidor.", inline: true },
        { name: "CARGOS • " + roles.length, value: roleText, inline: false }
      ],
      footer: "CONSULTA SOLICITADA POR " + interaction.user.username
    });
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel("Abrir avatar").setStyle(ButtonStyle.Link).setURL(avatar));
    await interaction.editReply({ embeds: [embed], components: [row] });
  }
};
