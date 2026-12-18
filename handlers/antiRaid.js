"use strict";
const { EmbedBuilder, AuditLogEvent, PermissionFlagsBits } = require("discord.js");
const { getData } = require("../Events/Client/dbManager");

const JOIN_WINDOWS = new Map();
const DESTRUCTIVE_WINDOWS = new Map();
const ALERT_COOLDOWN = new Map();

function configFor(guildId) {
  return getData("anti-raid", guildId) || { enabled: false, joinLimit: 5, joinWindowSeconds: 10, timeoutMinutes: 10, destructiveLimit: 3 };
}
function getLogChannel(guild) {
  const id = getData("logs", guild.id)?.logChannelId;
  return id ? guild.channels.cache.get(id) || null : null;
}
async function sendAlert(guild, title, description, color = 0xDC2626, key = title) {
  const now = Date.now();
  const cooldownKey = guild.id + ":" + key;
  if (now - (ALERT_COOLDOWN.get(cooldownKey) || 0) < 30000) return;
  ALERT_COOLDOWN.set(cooldownKey, now);
  const channel = getLogChannel(guild);
  if (!channel || !channel.isTextBased()) return;
  const embed = new EmbedBuilder().setColor(color).setTitle(title).setDescription(description.slice(0, 4000))
    .setFooter({ text: "BRASIL RP • PROTEÇÃO ANTIRAID" }).setTimestamp();
  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
}

async function handleJoin(member) {
  if (!member.guild || member.user.bot) return;
  const config = configFor(member.guild.id);
  if (!config.enabled) return;
  const now = Date.now();
  const windowMs = Math.max(5000, Math.min(30000, Number(config.joinWindowSeconds) * 1000 || 10000));
  const limit = Math.max(3, Math.min(20, Number(config.joinLimit) || 5));
  const state = JOIN_WINDOWS.get(member.guild.id) || [];
  const recent = state.filter((entry) => now - entry.at <= windowMs);
  recent.push({ id: member.id, at: now });
  JOIN_WINDOWS.set(member.guild.id, recent);

  if (recent.length < limit) return;
  const raidKey = member.guild.id + ":join:" + Math.floor(now / windowMs);
  if (ALERT_COOLDOWN.has(raidKey)) {
    await member.timeout((Number(config.timeoutMinutes) || 10) * 60000, "Proteção antiraid: entrada em massa detectada").catch(() => null);
    return;
  }
  ALERT_COOLDOWN.set(raidKey, now);
  const duration = Math.max(1, Math.min(60, Number(config.timeoutMinutes) || 10));
  let quarantined = 0;
  for (const entry of recent) {
    const joined = await member.guild.members.fetch(entry.id).catch(() => null);
    if (!joined || joined.user.bot || joined.id === member.guild.ownerId) continue;
    const applied = await joined.timeout(duration * 60000, "Proteção antiraid: entrada em massa detectada").then(() => true).catch(() => false);
    if (applied) quarantined++;
  }
  await sendAlert(
    member.guild,
    "ALERTA DE RAID — ENTRADA EM MASSA",
    "**" + recent.length + "** contas entraram em aproximadamente " + Math.round(windowMs / 1000) + " segundos.\n" +
    "**Ação:** quarentena temporária de " + duration + " minuto(s).\n" +
    "**Contas isoladas:** " + quarantined + "/" + recent.length + ".\n\n" +
    "Revise os novos membros e remova os timeouts de usuários legítimos.",
    0xDC2626,
    "join-raid"
  );
}

async function handleDestructiveAction(guild, actionType, targetId) {
  const config = configFor(guild.id);
  if (!config.enabled) return;
  const auditType = actionType === "channel" ? AuditLogEvent.ChannelDelete : AuditLogEvent.RoleDelete;
  const logs = await guild.fetchAuditLogs({ type: auditType, limit: 3 }).catch(() => null);
  const entry = logs?.entries.find((item) => item.target?.id === targetId && Date.now() - item.createdTimestamp < 15000);
  if (!entry?.executor || entry.executor.id === guild.client.user.id || entry.executor.id === guild.ownerId) return;
  const now = Date.now();
  const key = guild.id + ":" + entry.executor.id;
  const state = (DESTRUCTIVE_WINDOWS.get(key) || []).filter((time) => now - time < 10000);
  state.push(now);
  DESTRUCTIVE_WINDOWS.set(key, state);
  if (state.length < Math.max(2, Math.min(10, Number(config.destructiveLimit) || 3))) return;

  const actor = await guild.members.fetch(entry.executor.id).catch(() => null);
  let action = "Atividade destrutiva detectada; revisão administrativa necessária.";
  if (actor && !actor.permissions.has(PermissionFlagsBits.Administrator) && actor.moderatable) {
    const applied = await actor.timeout(60 * 60 * 1000, "Proteção antiraid: exclusões em massa detectadas").then(() => true).catch(() => false);
    if (applied) action = "Responsável recebeu timeout de 1 hora.";
  } else if (actor?.permissions.has(PermissionFlagsBits.Administrator)) {
    action = "Responsável possui Administrador; nenhuma punição automática foi aplicada.";
  }
  DESTRUCTIVE_WINDOWS.set(key, []);
  await sendAlert(
    guild,
    "ALERTA ANTINUKE — EXCLUSÕES EM MASSA",
    "O usuário <@" + entry.executor.id + "> realizou **" + state.length + "** exclusões de canais/cargos em 10 segundos.\n" +
    "**Ação:** " + action + "\n**Recomendação:** verifique os registros de auditoria e as permissões da conta.",
    0xB91C1C,
    "destructive-" + entry.executor.id
  );
}

module.exports = { handleJoin, handleDestructiveAction };
