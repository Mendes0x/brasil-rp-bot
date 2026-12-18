"use strict";
const antiRaid = require("../../handlers/antiRaid");
module.exports = {
  name: "inviteCreate",
  once: false,
  async execute(invite) {
    if (invite.guild && invite.code) {
      await antiRaid.handleAuditAction(invite.guild, "inviteCreate", invite.code);
    }
  }
};