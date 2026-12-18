"use strict";
const { ActivityType } = require("discord.js");
async function publishWebsiteStatus(client) {
  const endpoint = process.env.WEBSITE_STATUS_URL;
  const secret = process.env.WEBSITE_STATUS_SECRET;
  if (!endpoint || !secret) return;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", "x-bot-status-secret": secret },
    body: JSON.stringify({
      botId: client.user.id,
      username: client.user.username,
      avatarUrl: client.user.displayAvatarURL({ extension: "png", size: 128 }),
      guildCount: client.guilds.cache.size
    }),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("O portal respondeu HTTP " + response.status);
}
module.exports = {
  name: "clientReady",
  once: true,
  async execute(client) {
    const ALLOWED_GUILD_ID = "1553816565223530606";
    for (const guild of client.guilds.cache.values()) {
      if (guild.id === ALLOWED_GUILD_ID) continue;
      try {
        console.warn("[GUILD] Servidor não autorizado detectado; saindo.");
        await guild.leave();
      } catch (error) {
        console.error("[GUILD] Não foi possível sair do servidor não autorizado:", error?.code || error?.name || "Error");
      }
    }
    const officialGuild = client.guilds.cache.get(ALLOWED_GUILD_ID);
    if (!officialGuild) {
      console.error("[GUILD] O servidor oficial não está disponível.");
    } else {
      await require("../../handlers/antiRaid").handleStartup(officialGuild);
      await require("../../handlers/serverRecovery").start(officialGuild);
    }
    await require("../../handlers/slashHandler").loadSlash(client);
    await require("./moonlinkSetup")(client);
    require("./playerStart")(client);
    console.info("[READY] Brasil RP conectado como " + client.user.tag + ".");
    const sendWebsiteStatus = () => {
      publishWebsiteStatus(client).catch((error) => {
        console.warn("[SITE] Não foi possível atualizar a presença no portal:", error?.message || error?.name || "Error");
      });
    };
    sendWebsiteStatus();
    setInterval(sendWebsiteStatus, 60000);
    require("../../handlers/websiteNotifications")(client);
    client.user.setPresence({
      activities: [{
        name: "😡 Em fúria contra raids | Brasil RP",
        type: ActivityType.Playing
      }],
      status: "online"
    });
  }
};
