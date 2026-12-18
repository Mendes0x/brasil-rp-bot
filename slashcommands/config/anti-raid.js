"use strict";
const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require("discord.js");
const { getData, setData } = require("../../Events/Client/dbManager");
const antiRaid = require("../../handlers/antiRaid");
const { createEmbed, COLORS } = require("../../utils/ui");
const GUILD_ID = "1553816565223530606";
const DEFAULTS = { enabled: true, joinLimit: 4, joinWindowSeconds: 10, timeoutMinutes: 15, destructiveLimit: 3, lockdownActive: false, previousVerificationLevel: null, trustedBotIds: [], trustedMemberIds: [] };

module.exports = {
  data: new SlashCommandBuilder().setName("antiraid").setDescription("Gerencie a proteção avançada do Brasil RP.")
    .addSubcommand((s) => s.setName("ativar").setDescription("Ativa a detecção de raid e Anti-Nuke."))
    .addSubcommand((s) => s.setName("desativar").setDescription("Suspende a detecção normal; defesas críticas de lockdown continuam ativas."))
    .addSubcommand((s) => s.setName("status").setDescription("Mostra o estado e as permissões de segurança."))
    .addSubcommand((s) => s.setName("limites").setDescription("Ajusta os limites de detecção.")
      .addIntegerOption((o) => o.setName("entradas").setDescription("Entradas para disparar (3 a 20).").setMinValue(3).setMaxValue(20).setRequired(true))
      .addIntegerOption((o) => o.setName("janela").setDescription("Janela em segundos (5 a 30).").setMinValue(5).setMaxValue(30).setRequired(true))
      .addIntegerOption((o) => o.setName("timeout").setDescription("Quarentena em minutos (1 a 60).").setMinValue(1).setMaxValue(60).setRequired(true)))
    .addSubcommand((s) => s.setName("lockdown").setDescription("Ativa ou encerra a verificação máxima do servidor.")
      .addStringOption((o) => o.setName("acao").setDescription("Escolha a ação.").setRequired(true)
        .addChoices({ name: "Ativar", value: "ativar" }, { name: "Desativar", value: "desativar" })))
    .addSubcommand((s) => s.setName("confiar-bot").setDescription("Autoriza um bot antes de adicioná-lo ao servidor.")
      .addStringOption((o) => o.setName("id").setDescription("ID de usuário do bot (17 a 20 dígitos).").setMinLength(17).setMaxLength(20).setRequired(true)))
    .addSubcommand((s) => s.setName("remover-bot").setDescription("Remove um bot da lista de confiança.")
      .addStringOption((o) => o.setName("id").setDescription("ID de usuário do bot.").setMinLength(17).setMaxLength(20).setRequired(true)))
    .addSubcommand((s) => s.setName("confiar-membro").setDescription("Autoriza um membro da equipe antes de uma operação de segurança.")
      .addStringOption((o) => o.setName("id").setDescription("ID de usuário do membro (17 a 20 dígitos).").setMinLength(17).setMaxLength(20).setRequired(true)))
    .addSubcommand((s) => s.setName("remover-membro").setDescription("Remove um membro da lista de equipe confiável.")
      .addStringOption((o) => o.setName("id").setDescription("ID de usuário do membro.").setMinLength(17).setMaxLength(20).setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction, client) {
    if (interaction.guildId !== GUILD_ID) {
      return interaction.reply({ content: "Este comando só funciona no servidor oficial do Brasil RP.", flags: MessageFlags.Ephemeral });
    }
    const guild = interaction.guild;
    const sub = interaction.options.getSubcommand();
    const config = { ...DEFAULTS, ...(getData("anti-raid", guild.id) || {}) };

    const requestedLockdownAction = sub === "lockdown" ? interaction.options.getString("acao") : null;
    const ownerOnlyAction = sub === "desativar" || sub === "limites" ||
      sub === "confiar-bot" || sub === "remover-bot" ||
      sub === "confiar-membro" || sub === "remover-membro" ||
      (sub === "lockdown" && requestedLockdownAction === "desativar");
    if (ownerOnlyAction && interaction.user.id !== guild.ownerId) {
      return interaction.reply({
        content: "Por segurança, somente o proprietário do servidor pode desativar a proteção, encerrar o lockdown, alterar os limites ou gerenciar a lista de bots confiáveis.",
        flags: MessageFlags.Ephemeral
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    let automodResult = null;
    if (sub === "ativar") {
      config.enabled = true;
      automodResult = await antiRaid.ensureAutoModeration(guild);
      setData("anti-raid", guild.id, config);
    }
    if (sub === "desativar") {
      config.enabled = false;
      setData("anti-raid", guild.id, config);
      automodResult = config.lockdownActive
        ? { ok: true, reason: "Regras mantidas ativas porque o lockdown continua aberto." }
        : await antiRaid.disableAutoModeration(guild);
    }
    if (sub === "limites") {
      config.joinLimit = interaction.options.getInteger("entradas");
      config.joinWindowSeconds = interaction.options.getInteger("janela");
      config.timeoutMinutes = interaction.options.getInteger("timeout");
      setData("anti-raid", guild.id, config);
    }
    if (sub === "lockdown") {
      const action = interaction.options.getString("acao");
      try {
        if (action === "ativar") {
          config.enabled = true;
          await antiRaid.activateLockdown(guild, config, "lockdown manual ativado por administrador");
          automodResult = await antiRaid.ensureAutoModeration(guild);
        } else {
          const restored = await antiRaid.deactivateLockdown(guild, config);
          if (!config.enabled) automodResult = await antiRaid.disableAutoModeration(guild);
          setData("anti-raid", guild.id, config);
          const inviteResult = await require("../../handlers/serverRecovery").sendRecoveryInvites(guild).catch((error) => ({
            attempted: 0,
            sent: 0,
            failed: 0,
            pendingBans: 0,
            error: error?.code || error?.message || "convites indisponíveis"
          }));
          const inviteSummary = inviteResult.attempted
            ? "\\n**Convites:** " + inviteResult.sent + " DM(s) enviadas; " + inviteResult.failed + " não entregues."
            : inviteResult.error
              ? "\\n**Convites:** não foi possível distribuir automaticamente (" + inviteResult.error + "). Use /recuperacao convites após conferir as permissões."
              : "\\n**Convites:** nenhum membro elegível aguardando retorno.";
          const pendingBanSummary = inviteResult.pendingBans
            ? "\\n**Banidos aguardando revisão/desbanimento:** " + inviteResult.pendingBans + "."
            : "";
          const inviteFields = inviteResult.inviteUrl
            ? [{ name: "LINK PARA DISTRIBUIÇÃO MANUAL", value: inviteResult.inviteUrl, inline: false }]
            : [];
          return interaction.editReply({ embeds: [createEmbed({ client, title: "Lockdown encerrado",
            description: "Nível de verificação restaurado para " + restored + ". A detecção permanece " + (config.enabled ? "ativa" : "desativada") + "." + inviteSummary + pendingBanSummary,
            color: COLORS.success, fields: inviteFields, footer: "BRASIL RP • CENTRAL DE SEGURANÇA" })] });
        }
      } catch (error) {
        config.lockdownActive = true;
        setData("anti-raid", guild.id, config);
        return interaction.editReply({ content: "Não foi possível alterar a verificação. O bot precisa da permissão **Gerenciar servidor**. Erro: " + (error?.code || "permissão insuficiente") });
      }
      setData("anti-raid", guild.id, config);
    }
    if (sub === "confiar-bot" || sub === "remover-bot") {
      const botId = interaction.options.getString("id", true).trim();
      if (!/^\d{17,20}$/.test(botId)) return interaction.editReply({ content: "Informe um ID válido do Discord, com 17 a 20 dígitos." });
      config.trustedBotIds = Array.isArray(config.trustedBotIds) ? config.trustedBotIds : [];
      if (sub === "confiar-bot" && !config.trustedBotIds.includes(botId)) config.trustedBotIds.push(botId);
      if (sub === "remover-bot") config.trustedBotIds = config.trustedBotIds.filter((id) => id !== botId);
      setData("anti-raid", guild.id, config);
    }
    if (sub === "confiar-membro" || sub === "remover-membro") {
      const memberId = interaction.options.getString("id", true).trim();
      if (!/^\d{17,20}$/.test(memberId)) return interaction.editReply({ content: "Informe um ID válido do Discord, com 17 a 20 dígitos." });
      if (memberId === guild.ownerId) return interaction.editReply({ content: "O proprietário já é considerado confiável e não precisa ser cadastrado." });
      config.trustedMemberIds = Array.isArray(config.trustedMemberIds) ? config.trustedMemberIds : [];
      if (sub === "confiar-membro" && !config.trustedMemberIds.includes(memberId)) config.trustedMemberIds.push(memberId);
      if (sub === "remover-membro") config.trustedMemberIds = config.trustedMemberIds.filter((id) => id !== memberId);
      setData("anti-raid", guild.id, config);
    }

    const botMember = guild.members.me;
    const checks = [
      ["Moderar membros", PermissionFlagsBits.ModerateMembers],
      ["Expulsar membros", PermissionFlagsBits.KickMembers],
      ["Ver registro de auditoria", PermissionFlagsBits.ViewAuditLog],
      ["Gerenciar servidor", PermissionFlagsBits.ManageGuild],
      ["Gerenciar cargos", PermissionFlagsBits.ManageRoles]
    ];
    const missing = botMember ? checks.filter(([, bit]) => !botMember.permissions.has(bit)).map(([label]) => label) : checks.map(([label]) => label);
    const verification = ["Nenhuma", "Baixa", "Média", "Alta", "Mais alta (telefone)"][guild.verificationLevel] || "Desconhecida";
    const automodStatus = sub === "status" ? await antiRaid.getAutoModerationStatus(guild) : null;
    const automodLabel = automodStatus
      ? (automodStatus.ok
          ? automodStatus.active + "/" + automodStatus.total + " regras de AutoMod ativas" +
            (automodStatus.preserved?.length ? "; regras preexistentes preservadas: " + automodStatus.preserved.join(", ") : "") +
            (automodStatus.conflicts.length ? "; revisão necessária: " + automodStatus.conflicts.join(", ") : "")
          : "Consulta falhou: " + automodStatus.reason)
      : automodResult
        ? (automodResult.reason
            ? automodResult.reason
            : automodResult.ok
              ? (automodResult.disabled !== undefined
                  ? automodResult.disabled + " regras próprias desativadas"
                  : "Regras de AutoMod conferidas/ativadas" +
                    (automodResult.preserved?.length ? "; preexistentes preservadas: " + automodResult.preserved.join(", ") : ""))
              : "Atenção: " + (automodResult.failed + " falhas"))
        : "Consulte /antiraid status";
    const logsId = getData("logs", guild.id)?.logChannelId;
    const sensitivePermissions = [
      PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild,
      PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles,
      PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.ManageThreads, PermissionFlagsBits.BanMembers,
      PermissionFlagsBits.KickMembers, PermissionFlagsBits.ModerateMembers
    ];
    const unmanageableSensitiveRoles = botMember
      ? guild.roles.cache.filter((role) =>
          role.id !== guild.id &&
          role.position >= botMember.roles.highest.position &&
          sensitivePermissions.some((permission) => role.permissions.has(permission))
        ).size
      : "indisponível";
    const title = sub === "status" ? "Central de segurança" :
      sub === "limites" ? "Limites atualizados" :
      sub === "confiar-bot" ? "Bot adicionado à lista confiável" :
      sub === "remover-bot" ? "Bot removido da lista confiável" :
      sub === "confiar-membro" ? "Membro autorizado" :
      sub === "remover-membro" ? "Membro removido da lista confiável" :
      sub === "lockdown" ? "Lockdown ativado" :
      config.enabled ? "Proteção Anti-Raid ativada" : "Proteção automática desativada";
    const embed = createEmbed({
      client, title,
      description: "Estado da proteção automatizada do Brasil RP.",
      color: config.lockdownActive ? COLORS.danger : config.enabled ? COLORS.success : COLORS.warning,
      fields: [
        { name: "DETECÇÃO AUTOMÁTICA", value: config.enabled ? "Ativa" : "Desativada", inline: true },
        { name: "LOCKDOWN", value: config.lockdownActive ? "Ativo" : "Inativo", inline: true },
        { name: "VERIFICAÇÃO", value: verification, inline: true },
        { name: "LIMITE DE ENTRADAS", value: config.joinLimit + " em " + config.joinWindowSeconds + "s", inline: true },
        { name: "QUARENTENA", value: config.timeoutMinutes + " minutos", inline: true },
        { name: "ANTI-NUKE INDIVIDUAL", value: config.destructiveLimit + " ações por conta em 10s", inline: true },
        { name: "ANTI-NUKE DISTRIBUÍDO", value: "6 ações em 10s por 2 ou mais contas", inline: true },
        { name: "BOTS CONFIÁVEIS", value: String((config.trustedBotIds || []).length), inline: true },
        { name: "EQUIPE CONFIÁVEL", value: String((config.trustedMemberIds || []).length), inline: true },
        { name: "CARGOS PRIVILEGIADOS ACIMA DO BOT", value: String(unmanageableSensitiveRoles), inline: true },
        { name: "AUTOMOD", value: automodLabel, inline: false },
        { name: "CANAL DE ALERTAS", value: logsId ? "<#" + logsId + ">" : "Não configurado — use /configurar-registros", inline: false },
        { name: "PERMISSÕES AUSENTES", value: missing.length ? missing.join(", ") : "Nenhuma permissão essencial ausente.", inline: false }
      ],
      footer: "BRASIL RP • CENTRAL DE SEGURANÇA"
    });
    return interaction.editReply({ embeds: [embed] });
  }
};
