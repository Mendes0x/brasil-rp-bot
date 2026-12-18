"use strict";
const { AuditLogEvent } = require("discord.js");
const antiRaid = require("../../handlers/antiRaid");
const recovery = require("../../handlers/serverRecovery");

module.exports = {
  name: "guildBanAdd",
  once: false,
  async execute(ban) {
    const guild = ban.guild;
    if (!guild || guild.id !== "1553816565223530606" || ban.user.bot) return;
    const entry = await antiRaid.findAuditEntry(
      guild,
      AuditLogEvent.MemberBanAdd,
      ban.user.id,
      10000,
      2
    );
    if (!entry || entry.target?.id !== ban.user.id) return;
    await recovery.handleBan(ban, entry);
    await antiRaid.handleBan(guild, ban.user.id, entry);
  }
};
