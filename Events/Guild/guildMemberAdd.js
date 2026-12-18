"use strict";
const { getData } = require("../Client/dbManager");
const antiRaid = require("../../handlers/antiRaid");
const { PermissionFlagsBits } = require("discord.js");

const BLOCKED_AUTOROLE_PERMISSIONS = [
  PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.BanMembers, PermissionFlagsBits.ModerateMembers,
  PermissionFlagsBits.MentionEveryone
];

module.exports = {
  name: "guildMemberAdd",
  async execute(member) {
    const isolated = await antiRaid.handleJoin(member);
    if (isolated) return;
    await require("../../handlers/serverRecovery").handleReturningMember(member);
    const data = getData("autorole", member.guild.id);
    if (!data) return;
    const roles = member.user.bot ? data.bots : data.users;
    if (!Array.isArray(roles) || !roles.length) return;
    const botMember = member.guild.members.me || await member.guild.members.fetchMe().catch(() => null);
    if (!botMember) return;
    for (const roleId of roles) {
      const role = member.guild.roles.cache.get(roleId);
      if (!role || role.id === member.guild.id) continue;
      if (role.position >= botMember.roles.highest.position) continue;
      if (BLOCKED_AUTOROLE_PERMISSIONS.some((permission) => role.permissions.has(permission))) {
        console.warn("[AUTOROLE] Cargo privilegiado bloqueado na atribuição automática:", role.id);
        continue;
      }
      await member.roles.add(role, "Cargo automático configurado").catch((error) => {
        console.warn("[AUTOROLE] Falha ao atribuir cargo automático:", error?.code || error?.name || "Error");
      });
    }
  }
};