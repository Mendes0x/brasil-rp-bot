"use strict";
const antiRaid = require("../../handlers/antiRaid");
module.exports = {
  name: "inviteDelete",
  once: false,
  async execute(invite) {
    if (invite.guild && invite.code) {
      await antiRaid.handleAuditAction(invite.guild, "inviteDelete", invite.code);
    }
  }
};