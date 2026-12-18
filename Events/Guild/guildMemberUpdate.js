"use strict";
const antiRaid = require("../../handlers/antiRaid");

module.exports = {
  name: "guildMemberUpdate",
  once: false,
  async execute(oldMember, newMember) {
    await antiRaid.handleMemberRoleEscalation(oldMember, newMember);
  }
};
