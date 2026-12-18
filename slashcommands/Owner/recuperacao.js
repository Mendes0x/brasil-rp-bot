"use strict";
const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require("discord.js");
const { createEmbed, COLORS } = require("../../utils/ui");
const recovery = require("../../handlers/serverRecovery");
const antiRaid = require("../../handlers/antiRaid");

const OWNER_ID = process.env.OWNER_ID;
const ALLOWED_GUILD_ID = "1553816565223530606";

module.exports = {
  data: new SlashCommandBuilder()
    .setName("recuperacao")
    .setDescription("Gerencie backups, restauração e retorno de membros do Brasil RP.")
    .addSubcommand((sub) => sub.setName("status").setDescription("Consulte backups e membros aguardando retorno."))
    .addSubcommand((sub) => sub.setName("backup").setDescription("Crie um ponto de recuperação manual agora."))
    .addSubcommand((sub) => sub.setName("restaurar").setDescription("Restaure a estrutura usando o último backup confiável."))
    .addSubcommand((sub) => sub.setName("convites").setDescription("Envie convites aos membros expulsos que podem receber DM."))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction, client) {
    if (!OWNER_ID || interaction.user.id !== OWNER_ID) {
      return interaction.reply({
        content: "Acesso negado. A central de recuperação é exclusiva do proprietário do bot.",
        flags: MessageFlags.Ephemeral
      });
    }
    if (!interaction.inGuild() || interaction.guildId !== ALLOWED_GUILD_ID) {
      return interaction.reply({
        content: "Este comando só funciona no servidor oficial do Brasil RP.",
        flags: MessageFlags.Ephemeral
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const guild = interaction.guild;
    const sub = interaction.options.getSubcommand();

    try {
      if (sub === "backup") {
        const backup = await recovery.createBackup(guild, "manual");
        const embed = createEmbed({
          client,
          title: "Ponto de recuperação criado",
          description: backup.kind === "incident"
            ? "O lockdown está ativo. A captura foi preservada como registro de incidente e não será considerada um backup confiável para restauração."
            : "A estrutura atual do servidor foi registrada e compactada.",
          color: COLORS.success,
          fields: [
            { name: "CARGOS", value: String(backup.roleCount), inline: true },
            { name: "CANAIS", value: String(backup.channelCount), inline: true },
            { name: "TAMANHO COMPACTADO", value: (backup.compressedBytes / 1024).toFixed(1) + " KB", inline: true },
            { name: "IDENTIFICADOR", value: "`" + backup.id + "`", inline: false },
            { name: "DATA", value: "<t:" + Math.floor(new Date(backup.createdAt).getTime() / 1000) + ":F>", inline: false }
          ],
          footer: "BRASIL RP • BACKUP E RECUPERAÇÃO"
        });
        return interaction.editReply({ embeds: [embed] });
      }

      if (sub === "restaurar") {
        const state = recovery.stateFor(guild.id);
        const baseline = recovery.latestBaseline(state);
        if (!baseline) {
          return interaction.editReply({
            content: antiRaid.configFor(guild.id).lockdownActive
              ? "Não existe um backup confiável anterior e o lockdown continua ativo. Não é seguro restaurar a partir do estado atual. A captura manual durante o lockdown fica registrada como incidente; após conter e revisar o servidor, encerre o lockdown e crie um novo backup confiável."
              : "Não existe um backup confiável disponível. Crie um ponto com /recuperacao backup antes de tentar restaurar."
          });
        }
        await recovery.createBackup(guild, "incident");
        const report = await recovery.restoreSnapshot(guild, baseline.snapshot);
        const embed = createEmbed({
          client,
          title: "Restauração estrutural concluída",
          description: "O sistema reconciliou a estrutura com o ponto de recuperação de <t:" + Math.floor(new Date(baseline.meta.createdAt).getTime() / 1000) + ":R>. Canais e cargos que não existiam no backup foram preservados para revisão manual, não apagados automaticamente.",
          color: report.errors.length ? COLORS.warning : COLORS.success,
          fields: [
            { name: "CARGOS RECRIADOS", value: String(report.rolesCreated), inline: true },
            { name: "CARGOS ATUALIZADOS", value: String(report.rolesUpdated), inline: true },
            { name: "CANAIS RECRIADOS", value: String(report.channelsCreated), inline: true },
            { name: "CANAIS ATUALIZADOS", value: String(report.channelsUpdated), inline: true },
            { name: "CARGOS EXTRAS PRESERVADOS", value: String(report.extraRolesPreserved), inline: true },
            { name: "CANAIS EXTRAS PRESERVADOS", value: String(report.extraChannelsPreserved), inline: true },
            { name: "ITENS IGNORADOS", value: String(report.skipped), inline: true },
            { name: "FALHAS", value: String(report.errors.length), inline: true }
          ],
          footer: "Mensagens e anexos apagados não podem ser reconstruídos pela API do Discord."
        });
        if (report.errors.length) {
          embed.addFields({ name: "PRIMEIRAS FALHAS", value: report.errors.slice(0, 5).join("\n").slice(0, 1000), inline: false });
        }
        return interaction.editReply({ embeds: [embed] });
      }

      if (sub === "convites") {
        const config = antiRaid.configFor(guild.id);
        if (config.lockdownActive) {
          return interaction.editReply({
            content: "O lockdown ainda está ativo. Convites estão suspensos durante a contenção. Encerre o lockdown quando o servidor estiver seguro e execute /recuperacao convites novamente."
          });
        }
        const result = await recovery.sendRecoveryInvites(guild);
        const embed = createEmbed({
          client,
          title: "Distribuição de convites concluída",
          description: "O sistema tentou enviar um convite oficial aos membros registrados como removidos. O Discord pode bloquear DMs para usuários sem canal privado disponível.",
          color: result.failed ? COLORS.warning : COLORS.success,
          fields: [
            { name: "DESTINATÁRIOS", value: String(result.attempted), inline: true },
            { name: "DMs ENVIADAS", value: String(result.sent), inline: true },
            { name: "DMs NÃO ENTREGUES", value: String(result.failed), inline: true },
            { name: "BANIDOS AINDA PENDENTES", value: String(result.pendingBans), inline: true },
            { name: "CONVITE DE RECUPERAÇÃO", value: result.inviteUrl || "Nenhum convite foi necessário ou pôde ser criado.", inline: false }
          ],
          footer: "Membros banidos precisam ser desbanidos antes de retornar."
        });
        return interaction.editReply({ embeds: [embed] });
      }

      if (sub === "status") {
        const status = await recovery.getStatus(guild);
        const config = antiRaid.configFor(guild.id);
        const baseline = status.baseline?.meta;
        const incident = status.lastIncident;
        const embed = createEmbed({
          client,
          title: "Central de backup e recuperação",
          description: "Monitoramento automático da estrutura do Brasil RP.",
          color: config.lockdownActive ? COLORS.danger : COLORS.primary,
          fields: [
            { name: "LOCKDOWN", value: config.lockdownActive ? "Ativo" : "Inativo", inline: true },
            { name: "BACKUPS ARMAZENADOS", value: String(status.snapshotCount), inline: true },
            { name: "ÚLTIMO BACKUP CONFIÁVEL", value: baseline ? "<t:" + Math.floor(new Date(baseline.createdAt).getTime() / 1000) + ":R>" : "Nenhum", inline: true },
            { name: "EXPULSOS AGUARDANDO RETORNO", value: String(status.pendingKicks), inline: true },
            { name: "BANIDOS AGUARDANDO REVISÃO", value: String(status.pendingBans), inline: true },
            { name: "ÚLTIMO INCIDENTE", value: incident?.at ? "<t:" + Math.floor(new Date(incident.at).getTime() / 1000) + ":F>\n" + incident.reason : "Nenhum registrado", inline: false },
            { name: "CONVITE DE RECUPERAÇÃO", value: status.recoveryInvite?.url || "Ainda não gerado", inline: false }
          ],
          footer: "Backups automáticos a cada 60 minutos, quando não há lockdown."
        });
        return interaction.editReply({ embeds: [embed] });
      }
    } catch (error) {
      console.error("[RECOVERY] Comando de recuperação falhou:", error?.stack || error);
      return interaction.editReply({
        content: "A operação de recuperação não foi concluída. Verifique as permissões Gerenciar cargos, Gerenciar canais, Criar convite instantâneo e os registros [RECOVERY] do bot. Código: " + (error?.code || "erro interno")
      });
    }
  }
};
