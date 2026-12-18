"use strict";
const antiRaid = require("../../handlers/antiRaid");

module.exports = {
  name: "guildBanAdd",
  once: false,
  async execute(ban) {
    await antiRaid.handleBan(ban.guild, ban.user.id);
  },
};
