"use strict";
const antiRaid = require("../../handlers/antiRaid");
module.exports = {
  name: "webhooksUpdate",
  once: false,
  async execute(channel) {
    await antiRaid.handleWebhookUpdate(channel);
  }
};