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
