"use strict";
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  GuildVerificationLevel
} = require("discord.js");
const { getData, setData } = require("../../Events/Client/dbManager");
const antiRaid = require("../../handlers/antiRaid");
const { createEmbed, COLORS } = require("../../utils/ui");

const ALLOWED_GUILD_ID = "1553816565223530606";
const defaults = {
  enabled: true,
  joinLimit: 4,
  joinWindowSeconds: 10,
  timeoutMinutes: 15,
  destructiveLimit: 3,
  lockdownActive: false,
  previousVerificationLevel: null,
  trustedBotIds: []
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName("antiraid")
    .setDescription("Gerencie a proteção avançada do Brasil RP.")
    .addSubcommand((s) => s.setName("ativar").setDescription("Ativa detecção de raid e Anti-Nuke."))
    .addSubcommand((s) => s.setName("desativar").setDescription("Desativa a detecção automática; não encerra lockdown ativo."))
    .addSubcommand((s) => s.setName("status").setDescription("Mostra o estado e as permissões de segurança."))
    .addSubcommand((s) => s.setName("limites").setDescription("Ajusta os limites de detecção de entrada em massa.")
      .addIntegerOption((o) => o.setName("entradas").setDescription("Entradas para disparar (3 a 20).").setMinValue(3).setMaxValue(20).setRequired(true))
      .addIntegerOption((o) => o.setName("janela").setDescription("Janela em segundos (5 a 30).").setMinValue(5).setMaxValue(30).setRequired(true))
      .addIntegerOption((o) => o.setName("timeout").setDescription("Quarentena em minutos (1 a 60).").setMinValue(1).setMaxValue(60).setRequired(true)))
    .addSubcommand((s) => s.setName("lockdown").setDescription("Ativa ou encerra o modo de segurança máxima.")
      .addStringOption((o) => o.setName("acao").setDescription("Escolha a ação.").setRequired(true)
        .addChoices({ name: "Ativar", value: "ativar" }, { name: "Desativar", value: "desativar" })))
    .addSubcommand((s) => s.setName("confiar-bot").setDescription("Adiciona um bot à lista de bots confiáveis.")
      .addUserOption((o) => o.setName("bot").setDescription("Selecione o bot confiável que já está no servidor.").setRequired(true)))
    .addSubcommand((s) => s.setName("remover-bot").setDescription("Remove um bot da lista de confiança.")
      .addUserOption((o) => o.setName("bot").setDescription("Selecione o bot.").setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction, client) {
    if (interaction.guildId !== ALLOWED_GUILD_ID) {
      return interaction.reply({ content: "Este comando só funciona no servidor oficial do Brasil RP.", flags: MessageFlags.Ephemeral });
    }

    const guild = interaction.guild;
    const sub = interaction.options.getSubcommand();
    const config = { ...defaults, ...(getData("anti-raid", guild.id) || {}) };
    const botMember = guild.members.me;
    const statusMode = sub === "status";

    if (sub === "ativar") {
      config.enabled = true;
      setData("anti-raid", guild.id, config);
    } else if (sub === "desativar") {
      config.enabled = false;
      setData("anti-raid", guild.id, config);
    } else if (sub === "limites") {
      config.joinLimit = interaction.options.getInteger("entradas");
      config.joinWindowSeconds = interaction.options.getInteger("janela");
      config.timeoutMinutes = interaction.options.getInteger("timeout");
      setData("anti-raid", guild.id, config);
    } else if (sub === "lockdown") {
      const action = interaction.options.getString("acao");
      try {
        if (action === "ativar") {
          config.enabled = true;
          await antiRaid.activateLockdown(guild, config, "lockdown manual solicitado por administrador");
          setData("anti-raid", guild.id, config);
        } else {
          const restored = await antiRaid.deactivateLockdown(guild, config);
          await interaction.reply({
            embeds: [createEmbed({
              client,
              title: "Lockdown encerrado",
              description: "A verificação do servidor foi restaurada para o nível anterior (" + restored + "). A detecção Anti-Raid permanece " + (config.enabled ? "ativa" : "desativada") + ".",
              color: COLORS.success,
              footer: "BRASIL RP • CENTRAL DE SEGURANÇA"
            })],
            flags: MessageFlags.Ephemeral
          });
          return;
        }
      } catch (error) {
        setData("anti-raid", guild.id, config);
        return interaction.reply({
          content: "Não foi possível alterar o nível de verificação. Confira se o bot possui a permissão **Gerenciar servidor**. O estado de lockdown foi mantido no sistema.",
          flags: MessageFlags.Ephemeral
        });
      }
    } else if (sub === "confiar-bot" || sub === "remover-bot") {
      const bot = interaction.options.getUser("bot");
      if (!bot.bot) return interaction.reply({ content: "A conta selecionada não é um bot.", flags: MessageFlags.Ephemeral });
      const inGuild = await guild.members.fetch(bot.id).catch(() => null);
      if (!inGuild) return interaction.reply({ content: "Esse bot não está no servidor.", flags: MessageFlags.Ephemeral });
      config.trustedBotIds = Array.isArray(config.trustedBotIds) ? config.trustedBotIds : [];
      if (sub === "confiar-bot") {
        if (!config.trustedBotIds.includes(bot.id)) config.trustedBotIds.push(bot.id);
      } else {
        config.trustedBotIds = config.trustedBotIds.filter((id) => id !== bot.id);
      }
      setData("anti-raid", guild.id, config);
    }

    const permissionChecks = [
      ["Moderar membros", PermissionFlagsBits.ModerateMembers],
      ["Expulsar membros", PermissionFlagsBits.KickMembers],
      ["Ver registro de auditoria", PermissionFlagsBits.ViewAuditLog],
      ["Gerenciar servidor", PermissionFlagsBits.ManageGuild],
      ["Gerenciar cargos", PermissionFlagsBits.ManageRoles]
    ];
    const missing = botMember
      ? permissionChecks.filter(([, permission]) => !botMember.permissions.has(permission)).map(([name]) => name)
      : permissionChecks.map(([name]) => name);
    const verificationLabel = ["Nenhuma", "Baixa", "Média", "Alta", "Mais alta (telefone)"][guild.verificationLevel] || "Desconhecida";
    const logId = getData("logs", guild.id)?.logChannelId;
    const active = config.enabled;

    const embed = createEmbed({
      client,
      title: statusMode ? "Central de segurança" : sub === "limites" ? "Limites de segurança atualizados" : sub === "confiar-bot" ? "Bot adicionado à lista confiável" : sub === "remover-bot" ? "Bot removido da lista confiável" : sub === "lockdown" ? "Lockdown ativado" : active ? "Proteção Anti-Raid ativada" : "Proteção automática desativada",
      description: statusMode
        ? "Resumo das defesas automatizadas e das permissões disponíveis para o bot."
        : "As alterações foram salvas na configuração de segurança do Brasil RP.",
      color: config.lockdownActive ? COLORS.danger : active ? COLORS.success : COLORS.warning,
      fields: [
        { name: "DETECÇÃO AUTOMÁTICA", value: active ? "Ativa" : "Desativada", inline: true },
        { name: "LOCKDOWN", value: config.lockdownActive ? "Ativo" : "Inativo", inline: true },
        { name: "VERIFICAÇÃO DO DISCORD", value: verificationLabel, inline: true },
        { name: "ENTRADAS", value: config.joinLimit + " em " + config.joinWindowSeconds + " segundos", inline: true },
        { name: "QUARENTENA", value: config.timeoutMinutes + " minutos", inline: true },
        { name: "ANTI-NUKE", value: config.destructiveLimit + " ações em 10 segundos", inline: true },
        { name: "BOTS CONFIÁVEIS", value: String((config.trustedBotIds || []).length), inline: true },
        { name: "CANAL DE ALERTAS", value: logId ? "<#" + logId + ">" : "Não configurado; configure /configurar-registros", inline: false },
        { name: "PERMISSÕES AUSENTES", value: missing.length ? missing.join(", ") : "Nenhuma das permissões essenciais está faltando.", inline: false }
      ],
      footer: "BRASIL RP • CENTRAL DE SEGURANÇA"
    });
    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }
};
