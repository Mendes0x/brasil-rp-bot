"use strict";
const { EmbedBuilder, AuditLogEvent, PermissionFlagsBits, GuildVerificationLevel } = require("discord.js");
const { getData, setData } = require("../Events/Client/dbManager");
const ALLOWED_GUILD_ID = "1553816565223530606";
const JOIN_WINDOWS = new Map();
const JOIN_LOCKS = new Map();
const ACTION_WINDOWS = new Map();
const GUILD_ACTION_WINDOWS = new Map();
const GUILD_NUKE_IN_PROGRESS = new Set();
const NUKE_IN_PROGRESS = new Set();
const LOCKDOWN_REFRESHERS = new Map();
const PROCESSED_AUDIT = new Set();
const ALERT_COOLDOWN = new Map();

function defaults() {
  return { enabled: true, joinLimit: 4, joinWindowSeconds: 10, timeoutMinutes: 15, destructiveLimit: 3, lockdownActive: false, previousVerificationLevel: null, trustedBotIds: [], trustedMemberIds: [] };
}
function configFor(guildId) {
  return { ...defaults(), ...(getData("anti-raid", guildId) || {}) };
}
function save(guildId, config) { setData("anti-raid", guildId, config); }
function logChannelFor(guild) {
  const id = getData("logs", guild.id)?.logChannelId;
  const channel = id ? guild.channels.cache.get(id) : null;
  if (channel?.isTextBased()) return channel;
  return guild.systemChannel?.isTextBased() ? guild.systemChannel : null;
}
async function sendAlert(guild, title, description, key = title) {
  const now = Date.now();
  const cooldownKey = guild.id + ":" + key;
  if (now - (ALERT_COOLDOWN.get(cooldownKey) || 0) < 30000) return;
  ALERT_COOLDOWN.set(cooldownKey, now);
  if (ALERT_COOLDOWN.size > 500) {
    for (const [storedKey, timestamp] of ALERT_COOLDOWN) {
      if (now - timestamp > 60000) ALERT_COOLDOWN.delete(storedKey);
    }
  }
  const channel = logChannelFor(guild);
  if (!channel) {
    console.warn("[ANTI-RAID] Incidente sem canal de alertas configurado.");
    return;
  }
  const embed = new EmbedBuilder().setColor(0xB91C1C).setTitle(title)
    .setDescription(String(description).slice(0, 4000))
    .setFooter({ text: "BRASIL RP • CENTRAL DE SEGURANÇA" }).setTimestamp();
  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function findAuditEntry(guild, type, targetId, maxAgeMs = 15000, attempts = 4) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const logs = await guild.fetchAuditLogs({ type, limit: 10 }).catch(() => null);
    const now = Date.now();
    const entry = logs?.entries.find((item) => {
      const resolvedTargetId = item.target?.id || item.targetId;
      const age = now - item.createdTimestamp;
      return resolvedTargetId === targetId && age >= 0 && age <= maxAgeMs;
    });
    if (entry) return entry;
    if (attempt < attempts - 1) await wait(350);
  }
  return null;
}

function ensureLockdownRefresher(guild) {
  if (LOCKDOWN_REFRESHERS.has(guild.id)) return;
  const timer = setInterval(async () => {
    const config = configFor(guild.id);
    if (!config.lockdownActive) {
      clearInterval(timer);
      LOCKDOWN_REFRESHERS.delete(guild.id);
      return;
    }
    const until = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const operations = [
      guild.setIncidentActions({ invitesDisabledUntil: until, dmsDisabledUntil: until })
    ];
    if (guild.verificationLevel !== GuildVerificationLevel.VeryHigh) {
      operations.push(guild.setVerificationLevel(
        GuildVerificationLevel.VeryHigh,
        "Brasil RP Anti-Raid: renovação automática do lockdown"
      ));
    }
    const outcomes = await Promise.allSettled(operations);
    const failed = outcomes.filter((item) => item.status === "rejected");
    if (failed.length) {
      console.error("[ANTI-RAID] Falha ao renovar ações de lockdown:", failed[0].reason?.code || failed[0].reason?.name || "Error");
    } else {
      console.info("[ANTI-RAID] Ações de lockdown renovadas por mais 24 horas.");
    }
  }, 12 * 60 * 60 * 1000);
  timer.unref?.();
  LOCKDOWN_REFRESHERS.set(guild.id, timer);
}

async function activateLockdown(guild, config, reason) {
  if (!config.lockdownActive) config.previousVerificationLevel = guild.verificationLevel;
  config.lockdownActive = true;
  save(guild.id, config);
  ensureLockdownRefresher(guild);
  // Discord allows incident actions for up to 24 hours. Keep them active for the full lockdown window.
  const incidentUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const operations = [
    guild.setIncidentActions({ invitesDisabledUntil: incidentUntil, dmsDisabledUntil: incidentUntil })
  ];
  if (guild.verificationLevel !== GuildVerificationLevel.VeryHigh) {
    operations.push(guild.setVerificationLevel(
      GuildVerificationLevel.VeryHigh,
      "Brasil RP Anti-Raid: " + String(reason || "lockdown").slice(0, 350)
    ));
  }
  const outcomes = await Promise.allSettled(operations);
  const failures = outcomes.filter((result) => result.status === "rejected");
  if (failures.length) throw failures[0].reason;
}
async function deactivateLockdown(guild, config) {
  const restore = Number.isInteger(config.previousVerificationLevel) ? config.previousVerificationLevel : GuildVerificationLevel.High;
  const outcomes = await Promise.allSettled([
    guild.setIncidentActions({ invitesDisabledUntil: null, dmsDisabledUntil: null }),
    guild.setVerificationLevel(restore, "Brasil RP Anti-Raid: lockdown encerrado por administrador")
  ]);
  const failures = outcomes.filter((result) => result.status === "rejected");
  if (failures.length) throw failures[0].reason;
  config.lockdownActive = false;
  config.previousVerificationLevel = null;
  save(guild.id, config);
  const refresher = LOCKDOWN_REFRESHERS.get(guild.id);
  if (refresher) clearInterval(refresher);
  LOCKDOWN_REFRESHERS.delete(guild.id);
  return restore;
}
async function quarantineMember(member, config, reason) {
  if (member.id === member.guild.ownerId) return "proprietário preservado";
  if ((config.trustedMemberIds || []).includes(member.id)) return "membro autorizado preservado";
  if (!member.user.bot && member.communicationDisabledUntilTimestamp && member.communicationDisabledUntilTimestamp > Date.now()) {
    return "membro já está em quarentena";
  }
  if (member.user.bot) {
    if ((config.trustedBotIds || []).includes(member.id)) return "bot confiável preservado";
    if (!member.kickable) return "bot não removido: confira hierarquia e permissão Expulsar membros";
    return await member.kick(reason).then(() => "bot suspeito expulso").catch(() => "falha ao expulsar bot");
  }
  if (member.permissions.has(PermissionFlagsBits.Administrator)) {
    if (!member.kickable) return "conta com Administrador não pode ser expulsa; mova o cargo do bot acima do cargo dela";
    return await member.kick(reason).then(() => "conta com Administrador expulsa por não estar autorizada").catch(() => "falha ao expulsar conta com Administrador");
  }
  if (!member.moderatable) {
    if (member.kickable) return await member.kick(reason).then(() => "membro privilegiado expulso por não poder ser colocado em quarentena").catch(() => "falha ao expulsar membro privilegiado");
    return "membro não moderável: confira a hierarquia e as permissões do bot";
  }
  const minutes = config.lockdownActive ? 60 : Math.max(1, Math.min(60, Number(config.timeoutMinutes) || 15));
  return await member.timeout(minutes * 60000, reason).then(() => "usuário em quarentena").catch(() => "falha ao aplicar quarentena");
}
async function handleJoinLocked(member) {
  const guild = member.guild;
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return false;
  const config = configFor(guild.id);
  if (!config.enabled && !config.lockdownActive) return false;
  const now = Date.now();
  const trustedBots = Array.isArray(config.trustedBotIds) ? config.trustedBotIds : [];
  const trustedMembers = Array.isArray(config.trustedMemberIds) ? config.trustedMemberIds : [];
  if (member.user.bot) {
    if (trustedBots.includes(member.id)) return Boolean(config.lockdownActive);
    const result = await quarantineMember(member, config, "Anti-Raid: bot não consta na lista de aplicativos autorizados");
    await sendAlert(guild, "BOT NÃO AUTORIZADO BLOQUEADO",
      "Um bot recém-adicionado foi detectado: <@" + member.id + ">.\n**Ação:** " + result + ".\nPara permitir um bot legítimo, o proprietário deve cadastrar seu ID em /antiraid confiar-bot antes de adicioná-lo.",
      "untrusted-bot-" + member.id);
    return true;
  }
  if (trustedMembers.includes(member.id)) return Boolean(config.lockdownActive);
  const windowMs = Math.max(5000, Math.min(30000, (Number(config.joinWindowSeconds) || 10) * 1000));
  const history = (JOIN_WINDOWS.get(guild.id) || []).filter((entry) => now - entry.at <= windowMs);
  history.push({ id: member.id, at: now, bot: member.user.bot });
  JOIN_WINDOWS.set(guild.id, history.slice(-100));

  if (config.lockdownActive) {
    const result = await quarantineMember(member, config, "Lockdown ativo: revisão de novos ingressos");
    await sendAlert(guild, "LOCKDOWN — NOVO INGRESSO ISOLADO",
      "Novo ingresso: <@" + member.id + "> (" + (member.user.bot ? "bot" : "usuário") + ").\n**Ação:** " + result + ".",
      "lockdown-join");
    return true;
  }
  const threshold = Math.max(3, Math.min(20, Number(config.joinLimit) || 4));
  if (history.length < threshold) return false;

  let lockdownMessage = "verificação máxima solicitada";
  try {
    await activateLockdown(guild, config, "entrada coordenada detectada");
  } catch (error) {
    config.lockdownActive = true;
    save(guild.id, config);
    lockdownMessage = "não foi possível elevar a verificação: " + (error?.code || error?.message || "permissão Gerenciar servidor ausente");
  }

  const results = [];
  for (const item of history) {
    const joined = await guild.members.fetch(item.id).catch(() => null);
    if (joined) results.push({ id: joined.id, result: await quarantineMember(joined, config, "Anti-Raid: onda coordenada de ingressos") });
  }
  const bots = results.filter((item) => item.result === "bot suspeito expulso").length;
  const quarantined = results.filter((item) => item.result === "usuário em quarentena").length;
  await sendAlert(guild, "ALERTA CRÍTICO — RAID COORDENADA DETECTADA",
    "**" + history.length + "** contas entraram em " + Math.round(windowMs / 1000) + " segundos.\n" +
    "**Lockdown:** " + lockdownMessage + ".\n**Bots removidos:** " + bots +
    "\n**Usuários em quarentena:** " + quarantined +
    "\nNovos ingressos serão isolados até um administrador encerrar o lockdown com /antiraid lockdown.",
    "join-raid");
  await require("./serverRecovery").handleRaid(guild, "entrada coordenada em massa detectada").catch((error) => {
    console.error("[RECOVERY] Recuperação automática da raid falhou:", error?.code || error?.message || error);
  });
  return true;
}

async function handleJoin(member) {
  const guildId = member.guild?.id;
  if (!guildId) return false;
  const previous = JOIN_LOCKS.get(guildId) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const tail = previous.then(() => gate);
  JOIN_LOCKS.set(guildId, tail);
  await previous;
  try {
    return await handleJoinLocked(member);
  } finally {
    release();
    if (JOIN_LOCKS.get(guildId) === tail) JOIN_LOCKS.delete(guildId);
  }
}

function auditTypeFor(action) {
  return {
    channelDelete: AuditLogEvent.ChannelDelete, roleDelete: AuditLogEvent.RoleDelete,
    channelCreate: AuditLogEvent.ChannelCreate, roleCreate: AuditLogEvent.RoleCreate,
    memberBan: AuditLogEvent.MemberBanAdd, memberKick: AuditLogEvent.MemberKick,
    inviteCreate: AuditLogEvent.InviteCreate, inviteDelete: AuditLogEvent.InviteDelete
  }[action] || null;
}
async function containActor(guild, actor, config, reason) {
  if (!actor) return "responsável não localizado; revisão manual necessária";
  if (actor.id === guild.ownerId) return "proprietário preservado";
  if (actor.user?.bot) {
    if (!actor.kickable) return "bot suspeito não pôde ser expulso; revise a hierarquia";
    return await actor.kick(reason).then(() => "bot suspeito expulso").catch(() => "falha ao expulsar bot suspeito");
  }
  if (actor.permissions.has(PermissionFlagsBits.Administrator)) {
    if (!actor.kickable) return "administrador não pode ser expulso pelo bot; revise a hierarquia";
    return await actor.kick(reason).then(() => "administrador suspeito expulso").catch(() => "falha ao expulsar administrador suspeito");
  }
  if (actor.moderatable) {
    return await actor.timeout(60 * 60 * 1000, reason).then(() => "responsável recebeu timeout de 1 hora").catch(() => "timeout falhou; revise a hierarquia");
  }
  if (actor.kickable) {
    return await actor.kick(reason).then(() => "responsável expulso por não poder ser colocado em quarentena").catch(() => "falha ao expulsar responsável");
  }
  return "responsável não moderável; revise a hierarquia e as permissões do bot";
}

async function processAuditEntry(guild, entry, action, config) {
  if (!entry?.executor || entry.executor.id === guild.client.user.id ||
      entry.executor.id === guild.ownerId || PROCESSED_AUDIT.has(entry.id)) return;
  PROCESSED_AUDIT.add(entry.id);
  if (PROCESSED_AUDIT.size > 2000) {
    const retained = [...PROCESSED_AUDIT].slice(-1000);
    PROCESSED_AUDIT.clear();
    for (const id of retained) PROCESSED_AUDIT.add(id);
  }

  const key = guild.id + ":" + entry.executor.id;
  const recent = (ACTION_WINDOWS.get(key) || []).filter((item) => Date.now() - item.at < 10000);
  recent.push({ at: Date.now(), action });
  ACTION_WINDOWS.set(key, recent);
  if (ACTION_WINDOWS.size > 1000) {
    for (const [storedKey, events] of ACTION_WINDOWS) {
      if (!events.length || Date.now() - events[events.length - 1].at > 60000) ACTION_WINDOWS.delete(storedKey);
    }
  }
  const guildWindow = (GUILD_ACTION_WINDOWS.get(guild.id) || []).filter((item) => Date.now() - item.at < 10000);
  guildWindow.push({ at: Date.now(), actorId: entry.executor.id, action });
  GUILD_ACTION_WINDOWS.set(guild.id, guildWindow);
  if (GUILD_ACTION_WINDOWS.size > 250) {
    for (const [guildKey, events] of GUILD_ACTION_WINDOWS) {
      if (!events.length || Date.now() - events[events.length - 1].at > 60000) GUILD_ACTION_WINDOWS.delete(guildKey);
    }
  }
  const distinctActors = new Set(guildWindow.map((item) => item.actorId));
  if (guildWindow.length >= 6 && distinctActors.size >= 2 && !GUILD_NUKE_IN_PROGRESS.has(guild.id)) {
    GUILD_NUKE_IN_PROGRESS.add(guild.id);
    GUILD_ACTION_WINDOWS.set(guild.id, []);
    try {
      await require("./serverRecovery").registerRecoveryActors(guild, [...distinctActors]);
      await activateLockdown(guild, config, "ações destrutivas coordenadas por múltiplas contas");
      await sendAlert(guild, "ALERTA CRÍTICO — ANTI-NUKE DISTRIBUÍDO",
        "**" + guildWindow.length + "** ações administrativas foram detectadas em 10 segundos, executadas por **" + distinctActors.size + "** contas diferentes.\n**Resposta:** lockdown global ativado. Revise imediatamente os registros de auditoria e as contas envolvidas.",
        "anti-nuke-distributed");
      await require("./serverRecovery").handleRaid(guild, "Anti-Nuke distribuído: ações coordenadas por múltiplas contas", { actorIds: [...distinctActors] });
    } catch (error) {
      await sendAlert(guild, "ALERTA CRÍTICO — ANTI-NUKE DISTRIBUÍDO",
        "Foram detectadas **" + guildWindow.length + "** ações em 10 segundos por **" + distinctActors.size + "** contas. O lockdown não foi totalmente aplicado: " + (error?.code || error?.message || "verifique Gerenciar servidor") + ".",
        "anti-nuke-distributed");
      await require("./serverRecovery").handleRaid(guild, "Anti-Nuke distribuído com falha parcial no lockdown", { actorIds: [...distinctActors] });
    } finally {
      GUILD_NUKE_IN_PROGRESS.delete(guild.id);
    }
  }

  if (recent.length < Math.max(2, Math.min(10, Number(config.destructiveLimit) || 3))) return;
  if (NUKE_IN_PROGRESS.has(key)) return;
  NUKE_IN_PROGRESS.add(key);

  try {
  let lockdownResult = "lockdown solicitado";
  try {
    await activateLockdown(guild, config, "atividade Anti-Nuke em massa detectada");
  } catch (error) {
    lockdownResult = "lockdown parcial: " + (error?.code || error?.message || "verifique Gerenciar servidor");
  }
  await require("./serverRecovery").registerRecoveryActors(guild, [entry.executor.id]);
  const actor = await guild.members.fetch(entry.executor.id).catch(() => null);
  const actorResult = await containActor(guild, actor, config, "Anti-Nuke: atividade destrutiva em massa");
  ACTION_WINDOWS.set(key, []);
  await sendAlert(guild, "ALERTA CRÍTICO — AÇÕES EM MASSA",
    "Responsável: <@" + entry.executor.id + ">\\n**Ações:** " + recent.length + " em 10 segundos (" + recent.map((item) => item.action).join(", ") + ").\\n" +
    "**Lockdown:** " + lockdownResult + ".\\n**Resposta:** " + actorResult + ".",
    "anti-nuke-" + entry.executor.id);
  await require("./serverRecovery").handleRaid(guild, "Anti-Nuke individual: ações destrutivas em massa", { actorIds: [entry.executor.id] });
  } finally {
    NUKE_IN_PROGRESS.delete(key);
  }
}

async function handleAuditAction(guild, action, targetId) {
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return;
  const config = configFor(guild.id);
  if (!config.enabled && !config.lockdownActive) return;
  const type = auditTypeFor(action);
  if (!type) return;
  const entry = await findAuditEntry(guild, type, targetId);
  return processAuditEntry(guild, entry, action, config);
}

async function handleWebhookUpdate(channel) {
  const guild = channel?.guild;
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return;
  const config = configFor(guild.id);
  if (!config.enabled && !config.lockdownActive) return;
  const webhookActions = [
    [AuditLogEvent.WebhookCreate, "webhookCreate"],
    [AuditLogEvent.WebhookUpdate, "webhookUpdate"],
    [AuditLogEvent.WebhookDelete, "webhookDelete"]
  ];
  for (const [type, action] of webhookActions) {
    const logs = await guild.fetchAuditLogs({ type, limit: 10 }).catch(() => null);
    const now = Date.now();
    const recent = logs?.entries.filter((entry) =>
      now - entry.createdTimestamp >= 0 && now - entry.createdTimestamp <= 15000
    ) || [];
    for (const entry of recent) {
      await processAuditEntry(guild, entry, action, config);
    }
  }
}
async function handleRolePermissionEscalation(oldRole, newRole) {
  const guild = newRole.guild;
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return;
  const config = configFor(guild.id);
  if (!config.enabled && !config.lockdownActive) return;
  const sensitive = [
    PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.ManageThreads, PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.ModerateMembers
  ];
  const gained = sensitive.filter((permission) => !oldRole.permissions.has(permission) && newRole.permissions.has(permission));
  if (!gained.length) return;

  await wait(800);
  const entry = await findAuditEntry(guild, AuditLogEvent.RoleUpdate, newRole.id);
  if (!entry?.executor || entry.executor.id === guild.ownerId || entry.executor.id === guild.client.user.id) return;
  await require("./serverRecovery").registerRecoveryActors(guild, [entry.executor.id]);

  try {
    await activateLockdown(guild, config, "concessão suspeita de permissões sensíveis em cargo");
  } catch (error) {
    console.warn("[ANTI-RAID] Lockdown parcial após escalada de cargo:", error?.code || error?.name || "Error");
  }
  const reverted = newRole.editable
    ? await newRole.setPermissions(oldRole.permissions.bitfield, "Anti-Raid: reversão de permissão sensível não autorizada").then(() => true).catch(() => false)
    : false;
  const actor = await guild.members.fetch(entry.executor.id).catch(() => null);
  const actorResult = await containActor(guild, actor, config, "Anti-Raid: tentativa de escalada de permissões");
  await sendAlert(guild, "ALERTA CRÍTICO — ESCALADA DE PERMISSÕES",
    "O cargo <@&" + newRole.id + "> recebeu permissões sensíveis.\\nResponsável: <@" + entry.executor.id + ">.\\n" +
    "**Lockdown:** ativado ou parcialmente aplicado.\\n**Permissões revertidas:** " +
    (reverted ? "sim" : "não; revise a hierarquia do bot") + ".\\n**Ação sobre o responsável:** " + actorResult + ".",
    "role-escalation-" + newRole.id);
  await require("./serverRecovery").handleRaid(guild, "escalada suspeita de permissões de cargo", { actorIds: [entry.executor.id] });
}

async function handleMemberRoleEscalation(oldMember, newMember) {
  const guild = newMember.guild;
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return;
  const config = configFor(guild.id);
  if (!config.enabled && !config.lockdownActive) return;
  if (newMember.id === guild.ownerId) return;

  const sensitive = [
    PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.ManageThreads, PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.KickMembers, PermissionFlagsBits.ModerateMembers,
    PermissionFlagsBits.MentionEveryone
  ];
  const addedRoles = newMember.roles.cache.filter((role) =>
    !oldMember.roles.cache.has(role.id) &&
    sensitive.some((permission) => role.permissions.has(permission))
  );
  if (!addedRoles.size) return;

  const entry = await findAuditEntry(guild, AuditLogEvent.MemberRoleUpdate, newMember.id);
  if (entry?.executor?.id === guild.ownerId || entry?.executor?.id === guild.client.user.id) return;
  if (entry?.executor?.id) {
    await require("./serverRecovery").registerRecoveryActors(guild, [entry.executor.id]);
  }

  try {
    await activateLockdown(guild, config, "concessão suspeita de cargo privilegiado a membro");
  } catch (error) {
    console.warn("[ANTI-RAID] Lockdown parcial após concessão de cargo:", error?.code || error?.name || "Error");
  }

  const roleIds = [...addedRoles.keys()];
  const removed = await newMember.roles.remove(
    roleIds,
    "Anti-Raid: concessão de cargo com permissões sensíveis sem autorização"
  ).then(() => true).catch(() => false);

  const actor = entry?.executor ? await guild.members.fetch(entry.executor.id).catch(() => null) : null;
  const actorResult = await containActor(guild, actor, config, "Anti-Raid: concessão não autorizada de cargo privilegiado");

  await sendAlert(
    guild,
    "ALERTA CRÍTICO — CARGO PRIVILEGIADO CONCEDIDO",
    "Membro afetado: <@" + newMember.id + ">\\n" +
    "**Cargos sensíveis:** " + addedRoles.map((role) => role.name).join(", ").slice(0, 900) + "\\n" +
    "**Concessão removida:** " + (removed ? "sim" : "não; confira a hierarquia do bot") + "\\n" +
    "**Responsável:** " + (entry?.executor ? "<@" + entry.executor.id + ">" : "não identificado") + "\\n" +
    "**Lockdown:** ativado ou parcialmente aplicado.\\n**Ação sobre o responsável:** " + actorResult + ".",
    "member-role-escalation-" + newMember.id
  );
  await require("./serverRecovery").handleRaid(guild, "concessão suspeita de cargo privilegiado", { actorIds: entry?.executor?.id ? [entry.executor.id] : [] });
}

async function ensureAutoModeration(guild) {
  const me = guild.members.me;
  if (!me?.permissions.has(PermissionFlagsBits.ManageGuild)) {
    return { ok: false, reason: "permissão Gerenciar servidor ausente" };
  }
  const { AutoModerationActionType, AutoModerationRuleTriggerType, AutoModerationRuleEventType } = require("discord.js");
  const logChannel = logChannelFor(guild);
  const actions = [{ type: AutoModerationActionType.BlockMessage }];
  if (logChannel) {
    actions.push({
      type: AutoModerationActionType.SendAlertMessage,
      metadata: { channel: logChannel.id }
    });
  }
  const specs = [
    {
      name: "BRASIL RP • Bloqueio de spam",
      triggerType: AutoModerationRuleTriggerType.Spam,
      triggerMetadata: undefined
    },
    {
      name: "BRASIL RP • Bloqueio de menções em massa",
      triggerType: AutoModerationRuleTriggerType.MentionSpam,
      triggerMetadata: { mentionTotalLimit: 5, mentionRaidProtectionEnabled: true }
    }
  ];
  try {
    const rules = await guild.autoModerationRules.fetch();
    const results = [];
    const preserved = [];
    const conflicts = [];
    for (const spec of specs) {
      const existing = rules.find((rule) => rule.triggerType === spec.triggerType);
      if (existing) {
        const ownedByBot = existing.creatorId === guild.client.user.id;
        if (ownedByBot && existing.name === spec.name) {
          await existing.edit({
            actions,
            enabled: true,
            ...(spec.triggerMetadata ? { triggerMetadata: spec.triggerMetadata } : {}),
            reason: "Atualizar regras próprias do Anti-Raid do Brasil RP"
          });
        } else {
          const blocksMessages = Array.isArray(existing.actions) &&
            existing.actions.some((action) => action.type === AutoModerationActionType.BlockMessage);
          if (existing.enabled && blocksMessages) {
            preserved.push(existing.name);
          } else {
            const kind = spec.triggerType === AutoModerationRuleTriggerType.Spam ? "de spam" : "de menções";
            conflicts.push(
              "A regra " + kind + " existente \"" + existing.name +
              "\" foi preservada, mas está desativada ou não bloqueia mensagens. Revise-a no AutoMod do Discord."
            );
          }
        }
        results.push(existing.name);
        continue;
      }
      await guild.autoModerationRules.create({
        name: spec.name,
        eventType: AutoModerationRuleEventType.MessageSend,
        triggerType: spec.triggerType,
        ...(spec.triggerMetadata ? { triggerMetadata: spec.triggerMetadata } : {}),
        actions,
        enabled: true,
        reason: "Proteção preventiva Anti-Raid do Brasil RP"
      });
      results.push(spec.name);
    }
    return {
      ok: conflicts.length === 0,
      rules: results,
      preserved,
      conflicts,
      reason: conflicts.join(" ") || null,
      alertChannel: Boolean(logChannel)
    };
  } catch (error) {
    return { ok: false, reason: error?.code || error?.message || "falha ao configurar AutoMod" };
  }
}

async function disableAutoModeration(guild) {
  try {
    const rules = await guild.autoModerationRules.fetch();
    const ownedNames = new Set(["BRASIL RP • Bloqueio de spam", "BRASIL RP • Bloqueio de menções em massa"]);
    const owned = rules.filter((rule) => ownedNames.has(rule.name) && rule.creatorId === guild.client.user.id);
    const outcomes = await Promise.allSettled(owned.map((rule) => rule.setEnabled(false, "Desativado pelo proprietário via Anti-Raid")));
    const failures = outcomes.filter((item) => item.status === "rejected");
    return { ok: failures.length === 0, disabled: owned.size - failures.length, failed: failures.length };
  } catch (error) {
    return { ok: false, disabled: 0, failed: 0, reason: error?.code || error?.message || "falha ao desativar AutoMod" };
  }
}

async function getAutoModerationStatus(guild) {
  try {
    const { AutoModerationActionType, AutoModerationRuleTriggerType } = require("discord.js");
    const rules = await guild.autoModerationRules.fetch();
    const ownNames = ["BRASIL RP • Bloqueio de spam", "BRASIL RP • Bloqueio de menções em massa"];
    const triggerTypes = [AutoModerationRuleTriggerType.Spam, AutoModerationRuleTriggerType.MentionSpam];
    const owned = ownNames.map((name) =>
      rules.find((rule) => rule.name === name && rule.creatorId === guild.client.user.id) || null
    );
    const externalRules = triggerTypes.map((triggerType, index) =>
      rules.find((rule) =>
        rule.triggerType === triggerType &&
        !(rule.creatorId === guild.client.user.id && rule.name === ownNames[index])
      ) || null
    ).filter(Boolean);
    const isBlocking = (rule) => rule.enabled && Array.isArray(rule.actions) &&
      rule.actions.some((action) => action.type === AutoModerationActionType.BlockMessage);
    const preserved = externalRules.filter(isBlocking).map((rule) => rule.name);
    const conflicts = externalRules.filter((rule) => !isBlocking(rule)).map((rule) => rule.name);
    const activeOwned = owned.filter((rule) => rule?.enabled).length;
    return {
      ok: true,
      active: activeOwned + preserved.length,
      total: owned.filter(Boolean).length + externalRules.length,
      conflicts,
      preserved
    };
  } catch (error) {
    return { ok: false, reason: error?.code || error?.message || "não foi possível consultar as regras" };
  }
}
async function handleStartup(guild) {
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return;
  const config = configFor(guild.id);
  if (config.enabled || config.lockdownActive) {
    const automod = await ensureAutoModeration(guild);
    if (!automod.ok) {
      console.warn("[ANTI-RAID] AutoMod requer revisão:", automod.reason);
    } else if (automod.preserved?.length) {
      console.info("[ANTI-RAID] Regras de AutoMod de terceiros ativas e preservadas:", automod.preserved.join(", "));
    }
  }
  if (config.lockdownActive) {
    await activateLockdown(guild, config, "restaurar lockdown persistente após reinicialização").catch((error) => {
      console.warn("[ANTI-RAID] Não foi possível restaurar todas as ações de lockdown:", error?.code || error?.name || "Error");
    });
  }
}
async function handleBan(guild, userId, knownEntry = null) {
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return;
  const config = configFor(guild.id);
  if (!config.enabled && !config.lockdownActive) return;
  const entry = knownEntry || await findAuditEntry(guild, AuditLogEvent.MemberBanAdd, userId, 10000, 2);
  if (entry?.target?.id !== userId) return;
  return processAuditEntry(guild, entry, "memberBan", config);
}
async function handleKick(member, knownEntry = null) {
  const guild = member.guild;
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return;
  const config = configFor(guild.id);
  if (!config.enabled && !config.lockdownActive) return;
  // A memberRemove event also fires on voluntary leaves; only process a verified audit-log kick.
  const entry = knownEntry || await findAuditEntry(guild, AuditLogEvent.MemberKick, member.id, 10000, 2);
  if (entry?.target?.id !== member.id) return;
  return processAuditEntry(guild, entry, "memberKick", config);
}

module.exports = {
  configFor, handleJoin, handleAuditAction, handleWebhookUpdate, handleRolePermissionEscalation,
  handleStartup, handleBan, handleKick, handleMemberRoleEscalation, activateLockdown, deactivateLockdown,
  ensureLockdownRefresher, ensureAutoModeration, disableAutoModeration, getAutoModerationStatus, findAuditEntry
};
