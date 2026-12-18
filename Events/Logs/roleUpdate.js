"use strict";
const { EmbedBuilder, AuditLogEvent, PermissionsBitField } = require("discord.js");
const { getData } = require("../Client/dbManager");
const antiRaid = require("../../handlers/antiRaid");
const cooldowns = new Map();

module.exports = {
  name: "roleUpdate",
  once: false,
  async execute(oldRole, newRole) {
    if (!oldRole.guild) return;
    await antiRaid.handleRolePermissionEscalation(oldRole, newRole);
    const key = oldRole.guild.id + "-" + oldRole.id;
    if (cooldowns.has(key)) return;
    cooldowns.set(key, true);
    setTimeout(() => cooldowns.delete(key), 1000);
    const config = getData("logs", oldRole.guild.id);
    if (!config?.logChannelId) return;
    const logChannel = oldRole.guild.channels.cache.get(config.logChannelId);
    if (!logChannel) return;
    await new Promise((resolve) => setTimeout(resolve, 700));
    const logs = await oldRole.guild.fetchAuditLogs({ limit: 10, type: AuditLogEvent.RoleUpdate }).catch(() => null);
    const now = Date.now();
    const entry = logs?.entries.find((item) => {
      const targetId = item.target?.id || item.targetId;
      const age = now - item.createdTimestamp;
      return targetId === newRole.id && age >= 0 && age <= 10000;
    });
    const executor = entry?.executor ? "<@" + entry.executor.id + ">" : "Não identificado";
    const fields = [];
    if (oldRole.name !== newRole.name) fields.push({ name: "Nome", value: "Antes: " + oldRole.name + "\nAgora: " + newRole.name });
    if (oldRole.color !== newRole.color) fields.push({ name: "Cor", value: "Antes: #" + oldRole.color.toString(16).padStart(6, "0") + "\nAgora: #" + newRole.color.toString(16).padStart(6, "0"), inline: true });
    if (oldRole.permissions.bitfield !== newRole.permissions.bitfield) {
      const before = new PermissionsBitField(oldRole.permissions).toArray();
      const after = new PermissionsBitField(newRole.permissions).toArray();
      const added = after.filter((permission) => !before.includes(permission));
      const removed = before.filter((permission) => !after.includes(permission));
      if (added.length) fields.push({ name: "Permissões adicionadas", value: added.join(", ") });
      if (removed.length) fields.push({ name: "Permissões removidas", value: removed.join(", ") });
    }
    if (!fields.length) return;
    const embed = new EmbedBuilder().setTitle("Cargo atualizado")
      .setDescription("Alterações detectadas em " + newRole.toString() + ".")
      .addFields({ name: "Alterado por", value: executor }, ...fields)
      .setColor(0xD97706).setTimestamp();
    logChannel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  }
};