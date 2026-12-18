"use strict";
const {
  EmbedBuilder,
  AuditLogEvent,
  PermissionFlagsBits,
  GuildVerificationLevel
} = require("discord.js");
const { getData, setData } = require("../Events/Client/dbManager");

const ALLOWED_GUILD_ID = "1553816565223530606";
const JOIN_WINDOWS = new Map();
const DESTRUCTIVE_WINDOWS = new Map();
const PROCESSED_AUDIT = new Set();
const PROCESSED_JOIN = new Map();
const ALERT_COOLDOWN = new Map();

function defaults() {
  return {
    enabled: true,
    joinLimit: 4,
    joinWindowSeconds: 10,
    timeoutMinutes: 15,
    destructiveLimit: 3,
    lockdownActive: false,
    previousVerificationLevel: null,
    trustedBotIds: []
  };
}
function configFor(guildId) {
  return { ...defaults(), ...(getData("anti-raid", guildId) || {}) };
}
function saveConfig(guildId, config) {
  setData("anti-raid", guildId, config);
}
function logChannelFor(guild) {
  const id = getData("logs", guild.id)?.logChannelId;
  const configured = id ? guild.channels.cache.get(id) : null;
  if (configured?.isTextBased()) return configured;
  return guild.systemChannel?.isTextBased() ? guild.systemChannel : null;
}
async function sendAlert(guild, title, description, color = 0xDC2626, key = title) {
  const now = Date.now();
  const cooldownKey = guild.id + ":" + key;
  if (now - (ALERT_COOLDOWN.get(cooldownKey) || 0) < 30000) return;
  ALERT_COOLDOWN.set(cooldownKey, now);
  if (ALERT_COOLDOWN.size > 500) {
    for (const [entry, time] of ALERT_COOLDOWN) if (now - time > 60000) ALERT_COOLDOWN.delete(entry);
  }
  const channel = logChannelFor(guild);
  if (!channel) {
    console.warn("[ANTI-RAID] Incidente detectado, mas não há canal de registro configurado.");
    return;
  }
  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(String(description).slice(0, 4000))
    .setFooter({ text: "BRASIL RP • CENTRAL DE SEGURANÇA" })
    .setTimestamp();
  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch((error) => {
    console.warn("[ANTI-RAID] Não foi possível publicar o alerta:", error?.code || error?.name || "Error");
  });
}

async function activateLockdown(guild, config, reason) {
  if (!config.lockdownActive) {
    config.previousVerificationLevel = guild.verificationLevel;
    config.lockdownActive = true;
    saveConfig(guild.id, config);
  }
  if (guild.verificationLevel !== GuildVerificationLevel.VeryHigh) {
    await guild.setVerificationLevel(
      GuildVerificationLevel.VeryHigh,
      "Brasil RP Anti-Raid: " + String(reason || "lockdown de segurança").slice(0, 350)
    );
  }
  return true;
}

async function deactivateLockdown(guild, config) {
  const restoreLevel = Number.isInteger(config.previousVerificationLevel)
    ? config.previousVerificationLevel
    : GuildVerificationLevel.High;
  await guild.setVerificationLevel(
    restoreLevel,
    "Brasil RP Anti-Raid: lockdown encerrado por administrador"
  );
  config.lockdownActive = false;
  config.previousVerificationLevel = null;
  saveConfig(guild.id, config);
  return restoreLevel;
}

async function quarantineMember(member, config, reason) {
  const trustedBots = Array.isArray(config.trustedBotIds) ? config.trustedBotIds : [];
  const now = Date.now();
  const lastAction = PROCESSED_JOIN.get(member.id) || 0;
  if (now - lastAction < 60000) return "já analisado";
  PROCESSED_JOIN.set(member.id, now);
  if (PROCESSED_JOIN.size > 1000) {
    for (const [id, time] of PROCESSED_JOIN) if (now - time > 3600000) PROCESSED_JOIN.delete(id);
  }

  if (member.id === member.guild.ownerId) return "proprietário preservado";
  if (member.user.bot) {
    if (trustedBots.includes(member.id)) return "bot confiável preservado";
    if (!member.kickable) return "bot suspeito não removido: hierarquia/permissões insuficientes";
    const removed = await member.kick(reason).then(() => true).catch(() => false);
    return removed ? "bot suspeito expulso" : "falha ao expulsar bot suspeito";
  }

  if (member.permissions.has(PermissionFlagsBits.Administrator) ||
      member.permissions.has(PermissionFlagsBits.ManageGuild)) {
    return "membro com privilégio administrativo preservado para revisão";
  }
  if (!member.moderatable) return "membro não moderável: hierarquia/permissões insuficientes";
  const duration = Math.max(1, Math.min(60, Number(config.timeoutMinutes) || 15));
  const applied = await member.timeout(duration * 60000, reason).then(() => true).catch(() => false);
  return applied ? "membro colocado em quarentena" : "falha ao aplicar quarentena";
}

async function handleJoin(member) {
  const guild = member.guild;
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return false;
  const config = configFor(guild.id);
  if (!config.enabled && !config.lockdownActive) return false;

  const now = Date.now();
  const windowMs = Math.max(5000, Math.min(30000, Number(config.joinWindowSeconds) * 1000 || 10000));
  const limit = Math.max(3, Math.min(20, Number(config.joinLimit) || 4));
  const history = (JOIN_WINDOWS.get(guild.id) || []).filter((entry) => now - entry.at <= windowMs);
  history.push({ id: member.id, bot: member.user.bot, at: now });
  JOIN_WINDOWS.set(guild.id, history.slice(-100));

  if (config.lockdownActive) {
    const result = await quarantineMember(member, config, "Lockdown ativo: novo ingresso exige revisão da equipe");
    await sendAlert(
      guild,
      "LOCKDOWN — NOVO INGRESSO ISOLADO",
      "Novo membro: <@" + member.id + "> (" + (member.user.bot ? "bot" : "usuário") + ").\n**Ação:** " + result + ".",
      0xD97706,
      "lockdown-new-join"
    );
    return true;
  }

  if (history.length < limit) return false;

  let lockdownResult = "Lockdown registrado; nível de verificação máximo solicitado.";
  try {
    await activateLockdown(guild, config, "entrada coordenada de contas detectada");
  } catch (error) {
    lockdownResult = "Lockdown registrado, mas não foi possível elevar a verificação: " + (error?.code || error?.message || "permissão ausente");
    config.lockdownActive = true;
    saveConfig(guild.id, config);
  }

  const outcomes = [];
  for (const entry of history) {
    const joined = await guild.members.fetch(entry.id).catch(() => null);
    if (!joined) continue;
    outcomes.push({ id: joined.id, result: await quarantineMember(joined, config, "Proteção Anti-Raid: entrada coordenada detectada") });
  }

  const bots = outcomes.filter((entry) => entry.result.includes("bot suspeito expulso")).length;
  const quarantined = outcomes.filter((entry) => entry.result.includes("quarentena")).length;
  await sendAlert(
    guild,
    "ALERTA CRÍTICO — RAID COORDENADA DETECTADA",
    "**" + history.length + "** contas entraram em " + Math.round(windowMs / 1000) + " segundos.\n" +
    "**Lockdown:** " + lockdownResult + "\n" +
    "**Bots removidos:** " + bots + "\n" +
    "**Usuários em quarentena:** " + quarantined + "\n" +
    "**Ação contínua:** novos ingressos serão isolados até um administrador encerrar o lockdown com /antiraid lockdown.",
    0xB91C1C,
    "join-raid-critical"
  );
  return true;
}

function auditActionFor(actionType) {
  const actions = {
    channelDelete: AuditLogEvent.ChannelDelete,
    roleDelete: AuditLogEvent.RoleDelete,
    channelCreate: AuditLogEvent.ChannelCreate,
    roleCreate: AuditLogEvent.RoleCreate,
    memberBan: AuditLogEvent.MemberBanAdd,
    memberKick: AuditLogEvent.MemberKick
  };
  return actions[actionType] ?? null;
}

async function handleAuditAction(guild, actionType, targetId) {
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return;
  const config = configFor(guild.id);
  if (!config.enabled) return;
  const auditType = auditActionFor(actionType);
  if (!auditType) return;

  const logs = await guild.fetchAuditLogs({ type: auditType, limit: 5 }).catch(() => null);
  const entry = logs?.entries.find((item) =>
    item.target?.id === targetId && Date.now() - item.createdTimestamp >= 0 && Date.now() - item.createdTimestamp < 15000
  );
  if (!entry?.executor || entry.executor.id === guild.client.user.id || entry.executor.id === guild.ownerId) return;
  if (PROCESSED_AUDIT.has(entry.id)) return;
  PROCESSED_AUDIT.add(entry.id);
  if (PROCESSED_AUDIT.size > 1500) PROCESSED_AUDIT.clear();

  const now = Date.now();
  const key = guild.id + ":" + entry.executor.id;
  const recent = (DESTRUCTIVE_WINDOWS.get(key) || []).filter((item) => now - item.at < 10000);
  recent.push({ at: now, actionType });
  DESTRUCTIVE_WINDOWS.set(key, recent);
  const threshold = Math.max(2, Math.min(10, Number(config.destructiveLimit) || 3));
  if (recent.length < threshold) return;

  const actor = await guild.members.fetch(entry.executor.id).catch(() => null);
  let action = "Revisão administrativa necessária.";
  if (actor?.moderatable &&
      !actor.permissions.has(PermissionFlagsBits.Administrator) &&
      actor.id !== guild.ownerId) {
    const applied = await actor.timeout(60 * 60 * 1000, "Proteção Anti-Nuke: ações destrutivas em massa").then(() => true).catch(() => false);
    if (applied) action = "Responsável recebeu timeout de 1 hora.";
    else action = "Timeout não aplicado; confira a hierarquia e a permissão Moderar Membros.";
  } else if (actor?.permissions.has(PermissionFlagsBits.Administrator)) {
    action = "Responsável possui Administrador; não é possível aplicar timeout com segurança.";
  } else if (!actor) {
    action = "Responsável não localizado no servidor; verifique os registros.";
  }
  DESTRUCTIVE_WINDOWS.set(key, []);
  await sendAlert(
    guild,
    "ALERTA CRÍTICO — AÇÕES DESTRUTIVAS EM MASSA",
    "Responsável: <@" + entry.executor.id + ">\n**Ações detectadas:** " + recent.length + " em 10 segundos (" + recent.map((item) => item.actionType).join(", ") + ").\n**Resposta:** " + action + "\n**Importante:** confira imediatamente o Registro de Auditoria e remova permissões comprometidas.",
    0xB91C1C,
    "anti-nuke-" + entry.executor.id
  );
}

async function handleRolePermissionEscalation(oldRole, newRole) {
  const guild = newRole.guild;
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return;
  const config = configFor(guild.id);
  if (!config.enabled) return;

  const sensitive = [
    PermissionFlagsBits.Administrator,
    PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageWebhooks,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.ModerateMembers
  ];
  const gained = sensitive.filter((permission) => !oldRole.permissions.has(permission) && newRole.permissions.has(permission));
  if (!gained.length) return;

  await new Promise((resolve) => setTimeout(resolve, 800));
  const logs = await guild.fetchAuditLogs({ type: AuditLogEvent.RoleUpdate, limit: 5 }).catch(() => null);
  const entry = logs?.entries.find((item) =>
    item.target?.id === newRole.id && Date.now() - item.createdTimestamp >= 0 && Date.now() - item.createdTimestamp < 15000
  );
  if (!entry?.executor || entry.executor.id === guild.ownerId || entry.executor.id === guild.client.user.id) return;

  let reverted = false;
  if (newRole.editable) {
    reverted = await newRole.setPermissions(oldRole.permissions.bitfield, "Anti-Raid: reversão de concessão sensível não autorizada").then(() => true).catch(() => false);
  }
  const actor = await guild.members.fetch(entry.executor.id).catch(() => null);
  let moderated = false;
  if (actor?.moderatable && !actor.permissions.has(PermissionFlagsBits.Administrator)) {
    moderated = await actor.timeout(60 * 60 * 1000, "Anti-Raid: tentativa de escalada de permissões").then(() => true).catch(() => false);
  }
  await sendAlert(
    guild,
    "ALERTA CRÍTICO — ALTERAÇÃO DE PERMISSÕES",
    "O cargo <@&" + newRole.id + "> recebeu permissões sensíveis: **" + gained.map((permission) => String(permission)).join(", ") + "**.\n" +
    "Responsável identificado: <@" + entry.executor.id + ">.\n" +
    "Permissões revertidas: **" + (reverted ? "sim" : "não; verifique a hierarquia do bot") + "**.\n" +
    "Responsável colocado em timeout: **" + (moderated ? "sim" : "não") + "**.",
    0xB91C1C,
    "role-escalation-" + newRole.id
  );
}

async function handleBan(guild, userId) {
  return handleAuditAction(guild, "memberBan", userId);
}
async function handleKick(member) {
  return handleAuditAction(member.guild, "memberKick", member.id);
}

async function handleStartup(guild) {
  if (!guild || guild.id !== ALLOWED_GUILD_ID) return;
  const config = configFor(guild.id);
  if (!config.enabled && !config.lockdownActive) {
    config.enabled = true;
    saveConfig(guild.id, config);
  }
  if (config.lockdownActive && guild.verificationLevel !== GuildVerificationLevel.VeryHigh) {
    await guild.setVerificationLevel(GuildVerificationLevel.VeryHigh, "Anti-Raid: restabelecer lockdown persistente").catch((error) => {
      console.warn("[ANTI-RAID] Não foi possível restabelecer a verificação máxima:", error?.code || error?.name || "Error");
    });
  }
}

module.exports = {
  configFor,
  handleJoin,
  handleAuditAction,
  handleRolePermissionEscalation,
  handleBan,
  handleKick,
  handleStartup,
  activateLockdown,
  deactivateLockdown
};
