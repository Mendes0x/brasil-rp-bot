const { Manager } = require("moonlink.js");

module.exports = (client) => {
  if (client.manager) return;

  const nodes = [
    {
      identifier: "TRINIUMHOST V4 SSL",
      host: "lavalink-v4.triniumhost.com",
      port: 443,
      password: "free",
      secure: true,
      retryAmount: 10,
      retryDelay: 5000,
    },
    {
      identifier: "CRATEHOST V4 SSL",
      host: "lavalink-free.cratehost.in",
      port: 443,
      password: "https://cratehost.in",
      secure: true,
      retryAmount: 10,
      retryDelay: 5000,
    },
  ];

  client.manager = new Manager({
    nodes,
    reconnectTries: 10,
    reconnectTimeout: 5000,
    options: {
      // Evita restaurar players e estados de voz antigos após reinicializações.
      resume: false,
      defaultPlayer: {
        volume: 100,
        autoPlay: false,
        autoLeave: false,
        loop: "off",
      },
      search: {
        defaultPlatform: "youtube",
        resultLimit: 1,
      },
    },
    send: (guildId, payload) => {
      const guild = client.guilds.cache.get(guildId);
      if (guild) guild.shard.send(payload);
    },
  });

  client.on("raw", (packet) => {
    if (packet.t === "VOICE_STATE_UPDATE" || packet.t === "VOICE_SERVER_UPDATE") {
      client.manager.packetUpdate(packet);
    }
  });

  client.manager.on("nodeConnected", (node) => {
    console.info(`[LAVALINK] Nó conectado: ${node.identifier} session=${node.sessionId}`);
  });
  client.manager.on("nodeReconnect", (node) => {
    console.warn(`[LAVALINK] Reconectando ao nó ${node.identifier}`);
  });
  client.manager.on("nodeError", (node, error) => {
    console.error(`[LAVALINK] Erro no nó ${node.identifier}:`, error?.message || error);
  });
  client.manager.on("nodeDisconnect", (node, code, reason) => {
    console.warn(`[LAVALINK] Nó desconectado ${node.identifier}: ${code} ${reason || ""}`);
  });
  client.manager.on("nodeClose", (node, code, reason) => {
    console.warn(`[LAVALINK] Conexão encerrada ${node.identifier}: ${code} ${reason || ""}`);
  });

  client.manager.init(client.user.id);
};
