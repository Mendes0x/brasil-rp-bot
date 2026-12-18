"use strict";
const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const { getData, setData } = require("../../Events/Client/dbManager");
const { createEmbed, COLORS } = require("../../utils/ui");

const FORBIDDEN_ROLE_PERMISSIONS = [
  PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.ManageMessages,
  PermissionFlagsBits.ManageThreads, PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.BanMembers, PermissionFlagsBits.ModerateMembers,
  PermissionFlagsBits.MentionEveryone
];
module.exports = {
  data: new SlashCommandBuilder()
    .setName("cargo-automatico").setDescription("Configure a atribuição automática de cargos.")
    .addSubcommand((cmd) => cmd.setName("adicionar").setDescription("Adicione um cargo à atribuição automática.")
      .addStringOption((option) => option.setName("tipo").setDescription("Escolha quem receberá o cargo.").setRequired(true).addChoices({ name: "Usuários", value: "users" }, { name: "Robôs", value: "bots" }))
      .addRoleOption((option) => option.setName("cargo").setDescription("Selecione o cargo.").setRequired(true)))
    .addSubcommand((cmd) => cmd.setName("remover").setDescription("Remova um cargo da atribuição automática.")
      .addStringOption((option) => option.setName("tipo").setDescription("Escolha quem receberá o cargo.").setRequired(true).addChoices({ name: "Usuários", value: "users" }, { name: "Robôs", value: "bots" }))
      .addRoleOption((option) => option.setName("cargo").setDescription("Selecione o cargo.").setRequired(true)))
    .addSubcommand((cmd) => cmd.setName("mostrar").setDescription("Veja os cargos configurados."))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles),
  async execute(interaction, client) {
    await interaction.deferReply();
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;
    const botMember = guild.members.me || await guild.members.fetchMe().catch(() => null);
    const userMember = await guild.members.fetch(interaction.user.id).catch(() => null);
    const data = getData("autorole", guild.id) || { users: [], bots: [] };
    data.users = Array.isArray(data.users) ? data.users : [];
    data.bots = Array.isArray(data.bots) ? data.bots : [];
    const replyError = (description) => interaction.editReply({ embeds: [createEmbed({
      client, title: "Não foi possível atualizar os cargos", description, color: COLORS.warning, footer: "BRASIL RP • CONFIGURAÇÕES"
    })] });
    if (sub === "adicionar") {
      if (!botMember) return replyError("Não consegui consultar as permissões do bot. Tente novamente em instantes.");
      if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) return replyError("Preciso da permissão **Gerenciar cargos** para atribuir cargos automaticamente.");
      const type = interaction.options.getString("tipo");
      const role = interaction.options.getRole("cargo");
      if (role.id === guild.id) return replyError("O cargo @everyone não pode ser atribuído automaticamente.");
      if (role.position >= botMember.roles.highest.position) return replyError("Esse cargo está acima do meu cargo mais alto.");
      if (!userMember || role.position >= userMember.roles.highest.position) return replyError("Esse cargo está acima do seu cargo mais alto.");
      if (FORBIDDEN_ROLE_PERMISSIONS.some((permission) => role.permissions.has(permission))) return replyError("Cargos com permissões administrativas ou de moderação não podem ser atribuídos automaticamente.");
      if (data[type].includes(role.id)) return replyError("Esse cargo já está configurado.");
      data[type].push(role.id);
      setData("autorole", guild.id, data);
      return interaction.editReply({ embeds: [createEmbed({
        client, title: "Cargo automático adicionado", description: role + " agora será atribuído a novos " + (type === "users" ? "membros." : "robôs."),
        color: COLORS.success, fields: [{ name: "CATEGORIA", value: type === "users" ? "Usuários" : "Robôs", inline: true }, { name: "CARGO", value: role.toString(), inline: true }],
        footer: "BRASIL RP • CONFIGURAÇÕES"
      })] });
    }
    if (sub === "remover") {
      const type = interaction.options.getString("tipo");
      const role = interaction.options.getRole("cargo");
      if (!data[type].includes(role.id)) return replyError("Esse cargo não está configurado.");
      data[type] = data[type].filter((id) => id !== role.id);
      setData("autorole", guild.id, data);
      return interaction.editReply({ embeds: [createEmbed({
        client, title: "Cargo automático removido", description: role + " não será mais atribuído automaticamente.",
        color: COLORS.danger, fields: [{ name: "CATEGORIA", value: type === "users" ? "Usuários" : "Robôs", inline: true }, { name: "CARGO", value: role.toString(), inline: true }],
        footer: "BRASIL RP • CONFIGURAÇÕES"
      })] });
    }
    if (sub === "mostrar") {
      const usersRoles = data.users.length ? data.users.map((id) => "<@&" + id + ">").join("\n") : "Nenhum cargo configurado.";
      const botsRoles = data.bots.length ? data.bots.map((id) => "<@&" + id + ">").join("\n") : "Nenhum cargo configurado.";
      return interaction.editReply({ embeds: [createEmbed({
        client, title: "Cargos automáticos", description: "Resumo das regras de atribuição configuradas neste servidor.",
        color: COLORS.primary, fields: [
          { name: "MEMBROS", value: usersRoles, inline: true },
          { name: "ROBÔS", value: botsRoles, inline: true },
          { name: "TOTAL CONFIGURADO", value: String(data.users.length + data.bots.length), inline: false }
        ], footer: "BRASIL RP • CONFIGURAÇÕES"
      })] });
    }
  }
};
