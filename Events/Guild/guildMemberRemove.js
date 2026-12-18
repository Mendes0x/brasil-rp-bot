"use strict";
const { AuditLogEvent } = require("discord.js");
const antiRaid = require("../../handlers/antiRaid");
const recovery = require("../../handlers/serverRecovery");

module.exports = {
  name: "guildMemberRemove",
  once: false,
  async execute(member) {
    const guild = member.guild;
    if (!guild || guild.id !== "1553816565223530606" || member.user.bot) return;
    const entry = await antiRaid.findAuditEntry(
      guild,
      AuditLogEvent.MemberKick,
      member.id,
      10000,
      4
    );
    if (!entry || entry.target?.id !== member.id) return;
    await recovery.handleMemberRemove(member, entry);
    await antiRaid.handleKick(member, entry);
  }
};
