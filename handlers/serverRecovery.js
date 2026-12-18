"use strict";
const { EmbedBuilder, ChannelType, PermissionFlagsBits } = require("discord.js");
const { gzipSync, gunzipSync } = require("zlib");
const { randomUUID } = require("crypto");
const { getData, setData } = require("../Events/Client/dbManager");

const ALLOWED_GUILD_ID = "1553816565223530606";
const MAX_BACKUPS = 16;
const BACKUP_INTERVAL_MS = 60 * 60 * 1000;
const RAID_COOLDOWN_MS = 5 * 60 * 1000;
const STARTED = new Set();
const RAID_IN_PROGRESS = new Set();
const RESTORE_IN_PROGRESS = new Set();
const ALERT_COOLDOWNS = new Map();

const THREAD_TYPES = new Set([
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
  ChannelType.AnnouncementThread
]);

function stateFor(guildId) {
  const state = getData("server-recovery", guildId) || {};
  return {
    ...state,
    snapshots: Array.isArray(state.snapshots) ? state.snapshots : [],
    removedMembers: Array.isArray(state.removedMembers) ? state.removedMembers : [],
    roleMap: state.roleMap && typeof state.roleMap === "object" ? state.roleMap : {},
    channelMap: state.channelMap && typeof state.channelMap === "object" ? state.channelMap : {},
    lastIncident: state.lastIncident || null,
    recoveryInvite: state.recoveryInvite || null,
    recoveryActors: state.recoveryActors && typeof state.recoveryActors === "object"
      ? state.recoveryActors
      : { actorIds: [], expiresAt: null }
  };
}
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function saveState(guildId, patch) {
  const next = { ...stateFor(guildId), ...patch };
  setData("server-recovery", guildId, next);
  return next;
}
function serializeRole(role) {
  if (!role || typeof role !== "object" || !role.id || role.permissions?.bitfield === undefined || role.permissions?.bitfield === null) {
    throw new TypeError("Cargo inválido encontrado durante a serialização do backup.");
  }
  return {
    id: role.id,
    name: role.name,
    color: role.color,
    hoist: role.hoist,
    permissions: role.permissions.bitfield.toString(),
    position: role.position,
    mentionable: role.mentionable,
    managed: role.managed
  };
}
function serializeChannel(channel) {
  if (!channel || typeof channel !== "object" || !channel.id || typeof channel.name !== "string") {
    throw new TypeError("Canal inválido encontrado durante a serialização do backup.");
  }
  const overwrites = channel.permissionOverwrites?.cache
    ? [...channel.permissionOverwrites.cache.values()]
        .filter((item) => item && item.id && item.allow?.bitfield !== undefined && item.deny?.bitfield !== undefined)
        .map((item) => ({
          id: item.id,
          type: item.type,
          allow: item.allow.bitfield.toString(),
          deny: item.deny.bitfield.toString()
        }))
    : [];
  const result = {
    id: channel.id,
    name: channel.name,
    type: channel.type,
    parentId: channel.parentId || null,
    position: channel.position || 0,
    permissionOverwrites: overwrites
  };
  const optional = [
    "topic", "nsfw", "rateLimitPerUser", "bitrate", "userLimit",
    "rtcRegion", "videoQualityMode", "defaultAutoArchiveDuration",
    "defaultThreadRateLimitPerUser", "defaultForumLayout", "defaultSortOrder"
  ];
  for (const key of optional) {
    if (channel[key] !== undefined && channel[key] !== null) result[key] = channel[key];
  }
  if (Array.isArray(channel.availableTags)) {
    result.availableTags = channel.availableTags.map((tag) => ({
      name: tag.name,
      moderated: Boolean(tag.moderated),
      emojiId: tag.emojiId || null,
      emojiName: tag.emojiName || null
    }));
  }
  return result;
}
function decodeSnapshot(item) {
  if (!item?.payload) return null;
  try {
    const json = gunzipSync(Buffer.from(item.payload, "base64")).toString("utf8");
    const snapshot = JSON.parse(json);
    if (snapshot?.guildId !== ALLOWED_GUILD_ID || !Array.isArray(snapshot.roles) || !Array.isArray(snapshot.channels)) return null;
    return snapshot;
  } catch (error) {
    console.error("[RECOVERY] Backup inválido:", error?.message || error);
    return null;
  }
}
function latestBaseline(state) {
  const candidates = state.snapshots
    .filter((item) => item.kind === "baseline" || (item.kind === "manual" && item.trustedBaseline === true))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  for (const item of candidates) {
    const snapshot = decodeSnapshot(item);
    if (snapshot) return { meta: item, snapshot };
  }
  return null;
}
async function fetchStructure(guild) {
  const [rolesResult, channelsResult] = await Promise.allSettled([
    guild.roles.fetch(),
    guild.channels.fetch()
  ]);
  if (rolesResult.status !== "fulfilled") throw new Error("Não foi possível consultar todos os cargos: " + (rolesResult.reason?.code || rolesResult.reason?.message || "erro"));
  if (channelsResult.status !== "fulfilled") throw new Error("Não foi possível consultar todos os canais: " + (channelsResult.reason?.code || channelsResult.reason?.message || "erro"));
  const roles = [...rolesResult.value.values()]
    .filter((role) => role && typeof role === "object" && role.id && role.permissions?.bitfield !== undefined)
    .map(serializeRole);
  const channels = [...channelsResult.value.values()]
    .filter((channel) =>
      channel &&
      typeof channel === "object" &&
      channel.id &&
      typeof channel.name === "string" &&
      !THREAD_TYPES.has(channel.type) &&
      !(typeof channel.isThread === "function" && channel.isThread())
    )
    .map(serializeChannel);
  return {
    version: 1,
    guildId: guild.id,
    guildName: guild.name,
    createdAt: new Date().toISOString(),
    everyonePermissions: guild.roles.everyone.permissions.bitfield.toString(),
    roles,
    channels
  };
}
async function createBackup(guild, kind = "manual") {
  if (!guild || guild.id !== ALLOWED_GUILD_ID) throw new Error("Servidor não autorizado para backup.");
  const lockdownActive = require("./antiRaid").configFor(guild.id).lockdownActive;
  const snapshotKind = lockdownActive && kind !== "incident" ? "incident" : kind;
  const snapshot = await fetchStructure(guild);
  const compressed = gzipSync(Buffer.from(JSON.stringify(snapshot))).toString("base64");
  const meta = {
    id: randomUUID(),
    kind: snapshotKind,
    trustedBaseline: snapshotKind === "baseline" || (snapshotKind === "manual" && !lockdownActive),
    createdAt: snapshot.createdAt,
    roleCount: snapshot.roles.length,
    channelCount: snapshot.channels.length,
    compressedBytes: Buffer.byteLength(compressed, "utf8"),
    payload: compressed
  };
  const state = stateFor(guild.id);
  const ordered = [...state.snapshots, meta]
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const baselines = ordered.filter((item) => item.kind !== "incident").slice(-8);
  const incidents = ordered.filter((item) => item.kind === "incident").slice(-8);
  const snapshots = [...baselines, ...incidents]
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .slice(-MAX_BACKUPS);
  saveState(guild.id, { snapshots });
  console.info("[RECOVERY] Backup " + snapshotKind + " criado: " + meta.roleCount + " cargos, " + meta.channelCount + " canais." );
  return meta;
}
function getAlertChannel(guild) {
  const configuredId = getData("logs", guild.id)?.logChannelId;
  const configured = configuredId ? guild.channels.cache.get(configuredId) : null;
  if (configured?.isTextBased() && configured.viewable && configured.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.SendMessages)) return configured;
  const system = guild.systemChannel;
  if (system?.isTextBased() && system.viewable) return system;
  return guild.channels.cache.find((channel) =>
    channel.isTextBased?.() && channel.viewable &&
    channel.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.SendMessages)
  ) || null;
}
async function sendRecoveryAlert(guild, title, description) {
  const key = guild.id + ":" + title;
  const last = ALERT_COOLDOWNS.get(key) || 0;
  if (Date.now() - last < 30000) return false;
  ALERT_COOLDOWNS.set(key, Date.now());
  if (ALERT_COOLDOWNS.size > 300) {
    for (const [storedKey, at] of ALERT_COOLDOWNS) if (Date.now() - at > 60000) ALERT_COOLDOWNS.delete(storedKey);
  }
  const channel = getAlertChannel(guild);
  if (!channel) {
    console.warn("[RECOVERY] Sem canal disponível para notificar a equipe.");
    return false;
  }
  const embed = new EmbedBuilder()
    .setColor(0x1D4ED8)
    .setTitle(title)
    .setDescription(String(description).slice(0, 3900))
    .setFooter({ text: "BRASIL RP • BACKUP E RECUPERAÇÃO" })
    .setTimestamp();
  return channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).then(() => true).catch(() => false);
}
function mappedOverwrites(entries, roleMap, guild) {
  const result = [];
  for (const item of entries || []) {
    let id = item.id;
    if (item.type === 0) {
      const mappedId = roleMap[id];
      id = mappedId && guild.roles.cache.has(mappedId)
        ? mappedId
        : (guild.roles.cache.has(id) ? id : null);
      if (!id) continue;
    }
    result.push({
      id,
      type: item.type,
      allow: item.allow,
      deny: item.deny
    });
  }
  return result;
}
function channelOptions(saved, roleMap, guild, channelMap = {}) {
  const options = {
    name: saved.name,
    type: saved.type,
    permissionOverwrites: mappedOverwrites(saved.permissionOverwrites, roleMap, guild)
  };
  const mappedParentId = saved.parentId ? channelMap[saved.parentId] : null;
  const parentId = saved.parentId
    ? (mappedParentId && guild.channels.cache.has(mappedParentId)
        ? mappedParentId
        : (guild.channels.cache.has(saved.parentId) ? saved.parentId : null))
    : null;
  if (parentId) options.parent = parentId;
  const allowed = [
    "topic", "nsfw", "rateLimitPerUser", "bitrate", "userLimit",
    "rtcRegion", "videoQualityMode", "defaultAutoArchiveDuration",
    "defaultThreadRateLimitPerUser", "defaultForumLayout", "defaultSortOrder",
    "availableTags"
  ];
  for (const key of allowed) {
    if (saved[key] !== undefined && saved[key] !== null) options[key] = saved[key];
  }
  return options;
}
async function restoreSnapshot(guild, snapshot) {
  if (!snapshot || snapshot.guildId !== guild.id) throw new Error("O backup não pertence a este servidor.");
  if (RESTORE_IN_PROGRESS.has(guild.id)) throw new Error("Já existe uma restauração em andamento.");
  RESTORE_IN_PROGRESS.add(guild.id);
  const report = { rolesCreated: 0, rolesUpdated: 0, channelsCreated: 0, channelsUpdated: 0, extraRolesPreserved: 0, extraChannelsPreserved: 0, skipped: 0, errors: [] };
  const roleMap = {};
  try {
    await guild.roles.fetch();
    await guild.channels.fetch();

    const savedRoles = snapshot.roles.slice().sort((a, b) => a.position - b.position);
    const previousState = stateFor(guild.id);
    const previousRoleMap = previousState.roleMap || {};
    const previousChannelMap = previousState.channelMap || {};
    const everyone = savedRoles.find((role) => role.id === guild.id);
    if (everyone && snapshot.everyonePermissions) {
      await guild.roles.everyone.setPermissions(BigInt(snapshot.everyonePermissions), "Brasil RP Recovery: restaurar permissões @everyone")
        .catch((error) => report.errors.push("@everyone: " + (error?.code || error?.message || "falha")));
    }

    for (const saved of savedRoles) {
      if (saved.id === guild.id || saved.managed) continue;
      let role = guild.roles.cache.get(saved.id) ||
        (previousRoleMap[saved.id] ? guild.roles.cache.get(previousRoleMap[saved.id]) : null);
      try {
        if (role) {
          await role.edit({
            name: saved.name,
            color: saved.color,
            hoist: saved.hoist,
            permissions: BigInt(saved.permissions),
            mentionable: saved.mentionable
          }, "Brasil RP Recovery: reconciliar cargo do backup");
          report.rolesUpdated++;
        } else {
          role = await guild.roles.create({
            name: saved.name,
            color: saved.color,
            hoist: saved.hoist,
            permissions: BigInt(saved.permissions),
            mentionable: saved.mentionable,
            reason: "Brasil RP Recovery: recriar cargo removido do backup"
          });
          report.rolesCreated++;
        }
        roleMap[saved.id] = role.id;
      } catch (error) {
        report.errors.push("Cargo " + saved.name + ": " + (error?.code || error?.message || "falha"));
        report.skipped++;
      }
    }

    const positions = savedRoles
      .filter((saved) => saved.id !== guild.id && roleMap[saved.id])
      .map((saved) => ({ role: roleMap[saved.id], position: saved.position }));
    if (positions.length) {
      await guild.roles.setPositions(positions).catch((error) => {
        report.errors.push("Posições dos cargos: " + (error?.code || error?.message || "falha"));
      });
    }

    await guild.roles.fetch();
    const roleMapping = { ...previousRoleMap, ...roleMap };
    const savedChannels = snapshot.channels.slice().sort((a, b) => {
      const ac = a.type === ChannelType.GuildCategory ? 0 : 1;
      const bc = b.type === ChannelType.GuildCategory ? 0 : 1;
      return ac - bc || a.position - b.position;
    });

    const channelMap = {};
    for (const saved of savedChannels) {
      try {
        let channel = guild.channels.cache.get(saved.id) ||
          (previousChannelMap[saved.id] ? guild.channels.cache.get(previousChannelMap[saved.id]) : null);
        const options = channelOptions(saved, roleMapping, guild, { ...previousChannelMap, ...channelMap });
        if (channel) {
          const editOptions = { ...options };
          delete editOptions.type;
          await channel.edit(editOptions, "Brasil RP Recovery: restaurar estrutura do backup");
          report.channelsUpdated++;
        } else {
          channel = await guild.channels.create({
            ...options,
            reason: "Brasil RP Recovery: recriar canal removido do backup"
          });
          report.channelsCreated++;
        }
        channelMap[saved.id] = channel.id;
        if (channel.position !== saved.position) {
          await channel.setPosition(saved.position).catch((error) => {
            report.errors.push("Posição do canal " + saved.name + ": " + (error?.code || error?.message || "falha"));
          });
        }
      } catch (error) {
        report.errors.push("Canal " + saved.name + ": " + (error?.code || error?.message || "falha"));
        report.skipped++;
      }
    }

    const mappedRoleIds = new Set(Object.values(roleMapping));
    report.extraRolesPreserved = guild.roles.cache.filter((role) =>
      role.id !== guild.id && !role.managed && !mappedRoleIds.has(role.id)
    ).size;
    const mappedChannelIds = new Set(Object.values(channelMap));
    report.extraChannelsPreserved = guild.channels.cache.filter((channel) =>
      !channel.isThread?.() && !THREAD_TYPES.has(channel.type) && !mappedChannelIds.has(channel.id)
    ).size;
    saveState(guild.id, { roleMap: roleMapping, channelMap: { ...previousChannelMap, ...channelMap } });
    console.info("[RECOVERY] Restauração concluída.", report);
    return report;
  } finally {
    RESTORE_IN_PROGRESS.delete(guild.id);
  }
}
function registerRecoveryActors(guild, actorIds = []) {
  if (!guild || guild.id !== ALLOWED_GUILD_ID || !Array.isArray(actorIds)) return false;
  const config = require("./antiRaid").configFor(guild.id);
  const current = stateFor(guild.id).recoveryActors || {};
  const active = current.expiresAt && new Date(current.expiresAt).getTime() > Date.now()
    ? current.actorIds || []
    : [];
  const trustedIds = new Set([
    guild.ownerId,
    guild.client.user.id,
    ...(config.trustedMemberIds || []),
    ...(config.trustedBotIds || [])
  ]);
  const confirmed = actorIds.filter((id) =>
    typeof id === "string" && /^\d{17,20}$/.test(id) && !trustedIds.has(id)
  );
  if (!confirmed.length && !active.length) return false;
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  saveState(guild.id, {
    recoveryActors: {
      actorIds: [...new Set([...active, ...confirmed])],
      expiresAt
    }
  });
  return true;
}

async function handleRaid(guild, reason = "incidente Anti-Raid", options = {}) {
  if (!guild || guild.id !== ALLOWED_GUILD_ID || RAID_IN_PROGRESS.has(guild.id)) return null;
  const state = stateFor(guild.id);
  if (Array.isArray(options.actorIds) && options.actorIds.length) {
    registerRecoveryActors(guild, options.actorIds);
  }
  const recoveryActors = stateFor(guild.id).recoveryActors || {};
  const hostileActors = new Set(
    recoveryActors.expiresAt && new Date(recoveryActors.expiresAt).getTime() > Date.now()
      ? recoveryActors.actorIds || []
      : []
  );
  const trusted = require("./antiRaid").configFor(guild.id);
  if (hostileActors.size) {
    const recentCutoff = Date.now() - 10 * 60 * 1000;
    const marked = state.removedMembers.map((record) => {
      const removedAt = new Date(record.removedAt).getTime();
      const hostile = record.actorId && hostileActors.has(record.actorId) &&
        record.actorId !== guild.ownerId &&
        record.actorId !== guild.client.user.id &&
        !(trusted.trustedMemberIds || []).includes(record.actorId) &&
        !(trusted.trustedBotIds || []).includes(record.actorId);
      if (hostile && removedAt >= recentCutoff && !record.returnedAt) {
        return { ...record, recoveryEligible: true, recoveryIncidentAt: new Date().toISOString() };
      }
      return record;
    });
    saveState(guild.id, { removedMembers: marked });
  }
  const lastIncidentAt = state.lastIncident?.at ? new Date(state.lastIncident.at).getTime() : 0;
  if (Date.now() - lastIncidentAt < RAID_COOLDOWN_MS) return state.lastIncident;
  RAID_IN_PROGRESS.add(guild.id);
  try {
    const forensicBackup = await createBackup(guild, "incident");
    const baseline = latestBaseline(stateFor(guild.id));
    let restoration = null;
    let message = "";
    if (!baseline) {
      message = "Não existe um backup confiável anterior ao incidente. Foi criado um backup de evidência, mas a restauração automática não pode prosseguir.";
    } else {
      restoration = await restoreSnapshot(guild, baseline.snapshot);
      message = "Backup anterior: <t:" + Math.floor(new Date(baseline.meta.createdAt).getTime() / 1000) + ":R>. Estrutura reconciliada com o último ponto de recuperação.";
    }
    const incident = {
      at: new Date().toISOString(),
      reason,
      forensicBackupId: forensicBackup.id,
      baselineBackupId: baseline?.meta.id || null,
      restoration
    };
    saveState(guild.id, { lastIncident: incident });
    await sendRecoveryAlert(
      guild,
      baseline ? "BACKUP DE EMERGÊNCIA E RECUPERAÇÃO EXECUTADOS" : "BACKUP DE EMERGÊNCIA CRIADO",
      message + "\n**Canais recriados:** " + (restoration?.channelsCreated ?? 0) +
      "\n**Cargos recriados:** " + (restoration?.rolesCreated ?? 0) +
      "\n**Itens atualizados:** " + ((restoration?.channelsUpdated ?? 0) + (restoration?.rolesUpdated ?? 0)) +
      "\n**Falhas:** " + (restoration?.errors?.length ?? 0) +
      "\n**Cargos/canais extras preservados para revisão:** " + ((restoration?.extraRolesPreserved ?? 0) + (restoration?.extraChannelsPreserved ?? 0)) +
      "\n**Expulsos aguardando convite:** " + stateFor(guild.id).removedMembers.filter((item) => item.action === "kick" && item.recoveryEligible && !item.returnedAt).length +
      "\n**Banidos aguardando revisão:** " + stateFor(guild.id).removedMembers.filter((item) => item.action === "ban" && item.recoveryEligible && !item.returnedAt).length +
      "\n**Backup de evidência:** " + forensicBackup.id
    );
    return incident;
  } catch (error) {
    console.error("[RECOVERY] Falha na recuperação automática:", error?.stack || error);
    await sendRecoveryAlert(guild, "RECUPERAÇÃO AUTOMÁTICA PARCIAL", "O backup/restauro automático falhou: " + (error?.code || error?.message || "erro desconhecido") + ". Intervenção do proprietário necessária.");
    return null;
  } finally {
    RAID_IN_PROGRESS.delete(guild.id);
  }
}
async function recordRemoval(guild, user, action, auditEntry = null) {
  if (!guild || guild.id !== ALLOWED_GUILD_ID || !user?.id || user.bot) return null;
  const state = stateFor(guild.id);
  const members = [...state.removedMembers];
  const existingIndex = members.findIndex((item) => item.id === user.id && !item.returnedAt);
  const actorId = auditEntry?.executor?.id || null;
  const recoveryActors = state.recoveryActors || {};
  const recoveryActorsActive = recoveryActors.expiresAt &&
    new Date(recoveryActors.expiresAt).getTime() > Date.now() &&
    (recoveryActors.actorIds || []).includes(actorId);
  const trusted = require("./antiRaid").configFor(guild.id);
  const recoveryEligible = Boolean(
    recoveryActorsActive &&
    actorId !== guild.ownerId &&
    actorId !== guild.client.user.id &&
    !(trusted.trustedMemberIds || []).includes(actorId) &&
    !(trusted.trustedBotIds || []).includes(actorId)
  );
  const saved = {
    id: user.id,
    username: user.username || user.tag || "Usuário",
    action,
    removedAt: new Date().toISOString(),
    actorId,
    auditEntryId: auditEntry?.id || null,
    roleIds: action === "kick" && user.roles?.cache
      ? [...user.roles.cache.keys()].filter((id) => id !== guild.id)
      : [],
    dmSentAt: null,
    recoveryEligible,
    returnedAt: null
  };
  if (existingIndex >= 0) members.splice(existingIndex, 1);
  members.push(saved);
  saveState(guild.id, { removedMembers: members.slice(-500) });
  return saved;
}
async function handleReturningMember(member) {
  if (!member?.guild || member.guild.id !== ALLOWED_GUILD_ID || member.user.bot) return null;
  const state = stateFor(member.guild.id);
  const records = state.removedMembers.slice();
  const index = records.findIndex((item) => item.id === member.id && item.recoveryEligible && (item.action === "kick" || item.action === "ban") && !item.returnedAt);
  if (index < 0) return null;
  const record = records[index];
  const assigned = [];
  const manual = [];
  const sensitive = [
    PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.KickMembers, PermissionFlagsBits.ModerateMembers
  ];
  for (const oldRoleId of record.roleIds || []) {
    const mappedId = state.roleMap[oldRoleId] || oldRoleId;
    const role = member.guild.roles.cache.get(mappedId);
    if (!role || role.managed || role.position >= member.guild.members.me.roles.highest.position) continue;
    if (sensitive.some((permission) => role.permissions.has(permission))) {
      manual.push(role.name);
      continue;
    }
    await member.roles.add(role, "Brasil RP Recovery: restaurar cargos não privilegiados do membro retornando")
      .then(() => assigned.push(role.name))
      .catch((error) => manual.push(role.name + " (" + (error?.code || "falha") + ")"));
  }
  records[index] = { ...record, returnedAt: new Date().toISOString(), restoredRoles: assigned };
  saveState(member.guild.id, { removedMembers: records });
  await sendRecoveryAlert(
    member.guild,
    "MEMBRO RETORNOU AO BRASIL RP",
    "<@" + member.id + "> voltou ao servidor.\n**Cargos restaurados:** " + (assigned.length ? assigned.join(", ") : "nenhum") +
    (manual.length ? "\n**Cargos privilegiados para revisão manual:** " + manual.join(", ") : "")
  );
  return { assigned, manual };
}
async function handleMemberRemove(member, auditEntry = null) {
  const guild = member.guild;
  if (!guild || guild.id !== ALLOWED_GUILD_ID || member.user.bot) return null;
  const entry = auditEntry || await require("./antiRaid").findAuditEntry(guild, require("discord.js").AuditLogEvent.MemberKick, member.id, 10000, 2);
  if (!entry || entry.target?.id !== member.id) return null;
  const record = await recordRemoval(guild, member, "kick", entry);
  if (record) {
    await sendRecoveryAlert(guild, "MEMBRO EXPULSO REGISTRADO PARA RECUPERAÇÃO",
      "O membro **" + record.username + "** foi removido por <@" + (record.actorId || "0") + ">. O sistema guardou seus cargos originais e poderá enviar um convite de retorno quando o lockdown terminar.");
  }
  return record;
}
async function handleBan(ban, auditEntry = null) {
  const guild = ban.guild;
  if (!guild || guild.id !== ALLOWED_GUILD_ID || ban.user.bot) return null;
  const entry = auditEntry || await require("./antiRaid").findAuditEntry(guild, require("discord.js").AuditLogEvent.MemberBanAdd, ban.user.id, 10000, 2);
  if (!entry || entry.target?.id !== ban.user.id) return null;
  const record = await recordRemoval(guild, ban.user, "ban", entry);
  if (record) {
    await sendRecoveryAlert(guild, "BANIMENTO REGISTRADO PARA REVISÃO",
      "O membro **" + record.username + "** foi banido por <@" + (record.actorId || "0") + ">. O sistema registrou a ocorrência. O usuário precisará ser desbanido antes de receber um convite de retorno.");
  }
  return record;
}
async function createRecoveryInvite(guild) {
  if (!guild || guild.id !== ALLOWED_GUILD_ID) throw new Error("Servidor não autorizado.");
  const config = require("./antiRaid").configFor(guild.id);
  if (config.lockdownActive) throw new Error("Encerre o lockdown antes de gerar convites de recuperação.");
  const existing = stateFor(guild.id).recoveryInvite;
  if (existing?.url && existing.expiresAt && new Date(existing.expiresAt).getTime() > Date.now()) {
    return existing;
  }
  const channel = getAlertChannel(guild);
  if (!channel?.createInvite) throw new Error("Não há canal disponível para criar um convite. Verifique Criar convite instantâneo.");
  const invite = await channel.createInvite({
    maxAge: 7 * 24 * 60 * 60,
    maxUses: 0,
    temporary: false,
    unique: true,
    reason: "Brasil RP Recovery: convite de retorno para membros removidos durante incidente"
  });
  const saved = { url: invite.url, code: invite.code, createdAt: new Date().toISOString(), expiresAt: invite.expiresAt?.toISOString?.() || null, channelId: channel.id };
  saveState(guild.id, { recoveryInvite: saved });
  return saved;
}
async function sendRecoveryInvites(guild) {
  const state = stateFor(guild.id);
  const inviteExpired = !state.recoveryInvite?.expiresAt ||
    new Date(state.recoveryInvite.expiresAt).getTime() <= Date.now();
  const pending = state.removedMembers.filter((item) =>
    item.recoveryEligible &&
    (item.action === "kick" || item.action === "ban") &&
    !item.returnedAt &&
    (!item.dmSentAt || inviteExpired)
  );
  if (!pending.length) {
    return {
      attempted: 0, sent: 0, failed: 0,
      pendingBans: state.removedMembers.filter((item) => item.action === "ban" && item.recoveryEligible && !item.returnedAt).length
    };
  }

  const eligible = [];
  let stillBanned = 0;
  for (const record of pending) {
    const banCheck = await guild.bans.fetch(record.id)
      .then(() => ({ banned: true, unknown: false }))
      .catch((error) => {
        if (error?.code === 10026 || error?.status === 404) return { banned: false, unknown: false };
        return { banned: true, unknown: true };
      });
    if (banCheck.banned) {
      record.dmError = banCheck.unknown ? "BAN_STATUS_UNKNOWN" : "STILL_BANNED";
      stillBanned++;
    } else {
      eligible.push(record);
    }
  }
  if (!eligible.length) {
    saveState(guild.id, { removedMembers: state.removedMembers });
    return {
      attempted: pending.length,
      sent: 0,
      failed: 0,
      pendingBans: stillBanned,
      inviteUrl: null
    };
  }

  const invite = await createRecoveryInvite(guild);
  let sent = 0;
  let failed = 0;
  for (const record of eligible) {
    try {
      const user = await guild.client.users.fetch(record.id);
      await user.send({
        content: "Você foi removido do servidor Brasil RP durante um incidente de segurança. O servidor foi recuperado. Use este convite oficial para retornar: " + invite.url,
        allowedMentions: { parse: [] }
      });
      record.dmSentAt = new Date().toISOString();
      delete record.dmError;
      sent++;
    } catch (error) {
      failed++;
      record.dmError = error?.code === 50007
        ? "DM_NOT_AVAILABLE"
        : String(error?.code || error?.message || "SEND_FAILED").slice(0, 100);
    }
    await wait(800);
  }

  saveState(guild.id, { removedMembers: state.removedMembers });
  return {
    attempted: pending.length,
    sent,
    failed,
    pendingBans: stillBanned,
    inviteUrl: invite.url
  };
}
async function start(guild) {
  if (!guild || guild.id !== ALLOWED_GUILD_ID || STARTED.has(guild.id)) return;
  STARTED.add(guild.id);
  const config = require("./antiRaid").configFor(guild.id);
  const state = stateFor(guild.id);
  if (!latestBaseline(state)) {
    if (!config.lockdownActive) {
      await createBackup(guild, "baseline").catch((error) => console.error("[RECOVERY] Backup inicial falhou:", error?.message || error));
    } else {
      console.warn("[RECOVERY] Lockdown ativo sem backup anterior; não é seguro tratar o estado atual como baseline.");
    }
  }
  const timer = setInterval(async () => {
    const currentConfig = require("./antiRaid").configFor(guild.id);
    if (currentConfig.lockdownActive) return;
    try {
      await createBackup(guild, "baseline");
    } catch (error) {
      console.error("[RECOVERY] Backup periódico falhou:", error?.code || error?.message || error);
    }
  }, BACKUP_INTERVAL_MS);
  timer.unref?.();
}
async function getStatus(guild) {
  const state = stateFor(guild.id);
  const baseline = latestBaseline(state);
  return {
    baseline,
    snapshotCount: state.snapshots.length,
    pendingKicks: state.removedMembers.filter((item) => item.action === "kick" && item.recoveryEligible && !item.returnedAt).length,
    pendingBans: state.removedMembers.filter((item) => item.action === "ban" && item.recoveryEligible && !item.returnedAt).length,
    lastIncident: state.lastIncident,
    recoveryInvite: state.recoveryInvite
  };
}

module.exports = {
  start,
  createBackup,
  restoreSnapshot,
  handleRaid,
  registerRecoveryActors,
  recordRemoval,
  handleMemberRemove,
  handleBan,
  handleReturningMember,
  sendRecoveryInvites,
  getStatus,
  stateFor,
  latestBaseline
};
