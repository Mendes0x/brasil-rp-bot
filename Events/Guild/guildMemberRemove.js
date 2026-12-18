"use strict";
const antiRaid = require("../../handlers/antiRaid");

module.exports = {
  name: "guildMemberRemove",
  once: false,
  async execute(member) {
    await antiRaid.handleKick(member);
  },
};
