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
      guildCount: client.guilds.cache.size,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("O portal respondeu HTTP " + response.status);
}
const { ActivityType } = require("discord.js");

module.exports = {
  name: "clientReady",
  once: true,
  async execute(client) {
    const ALLOWED_GUILD_ID = "1553816565223530606";

    // Remove o bot de qualquer servidor que não seja o Brasil RP.
    for (const guild of client.guilds.cache.values()) {
      if (guild.id === ALLOWED_GUILD_ID) continue;
      try {
        console.warn(`[GUILD] Servidor não autorizado detectado (${guild.id}); saindo: ${guild.name}`);
        await guild.leave();
      } catch (error) {
        console.error(`[GUILD] Não foi possível sair do servidor ${guild.id}:`, error);
      }
    }

    if (!client.guilds.cache.has(ALLOWED_GUILD_ID)) {
      console.error(`[GUILD] O servidor autorizado ${ALLOWED_GUILD_ID} não está disponível. O bot não deve operar em outros servidores.`);
    }
    await require("../../handlers/slashHandler").loadSlash(client); // goes up 2 folders to reach the root "handlers" folder

    await require("./moonlinkSetup")(client); // same folder as this file (e.g. Events/Client/)
    require("./playerStart")(client); // same folder as this file (e.g. Events/Client/)

    console.info(`✅ Bot conectado como ${client.user.tag}!`);
    const sendWebsiteStatus = () => {
      publishWebsiteStatus(client).catch((error) => {
        console.warn("[SITE] Não foi possível atualizar a presença no portal:", error.message);
      });
    };
    sendWebsiteStatus();
    setInterval(sendWebsiteStatus, 60000);

    // Publicações e alterações do portal são encaminhadas ao canal oficial.
    require("../../handlers/websiteNotifications")(client);


    // ActivityType: Playing = 0, Streaming = 1, Listening = 2, Watching = 3, Custom = 4, Competing = 5
    // status: online = green, idle = yellow, dnd = red, invisible = gray

    const states = [
      { name: "Minecraft", type: ActivityType.Playing, status: "dnd" },
      { name: "Terraria", type: ActivityType.Playing, status: "dnd" },
      {
        name: `${client.guilds.cache.size} servidores`,
        type: ActivityType.Playing,
        status: "dnd",
      },
      { name: "Roblox", type: ActivityType.Playing, status: "dnd" },
      { name: "Valorant", type: ActivityType.Playing, status: "dnd" },

      /*{
        name: "Twitch",
        type: ActivityType.Streaming, // needs url below to work
        url: "https://www.twitch.tv/your_twitch_channel",
        status: "dnd",
      },*/
      /*{ name: "Spotify", type: ActivityType.Listening, status: "online" },*/
      /*{ name: "Tutoriais do YouTube", type: ActivityType.Watching, status: "idle" },*/
      /*{ name: "pela primeira posição", type: ActivityType.Competing, status: "online" },*/
      /*{ name: "Texto de status personalizado", type: ActivityType.Custom, status: "online" },*/
      /*{ name: "chess.com", type: ActivityType.Playing, status: "invisible" },*/
    ];

    let i = 0;

    setInterval(() => {
      const actual = states[i];

      client.user.setPresence({
        activities: [
          {
            name: actual.name,
            type: actual.type,
            url: actual.url || undefined,
          },
        ],
        status: actual.status,
      });
      i = (i + 1) % states.length;
    }, 5000); // (5000ms = 5 seconds)
  },
};
