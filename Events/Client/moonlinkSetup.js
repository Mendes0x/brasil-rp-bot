"use strict";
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
      priority: 0,
      retryAmount: 10,
      retryDelay: 5000,
    },
    {
      identifier: "CRATEHOST V4 SSL",
      host: "lavalink-free.cratehost.in",
      port: 443,
      password: "https://cratehost.in",
      secure: true,
      priority: 1,
      retryAmount: 10,
      retryDelay: 5000,
    },
  ];

  client.manager = new Manager({
    nodes,
    options: {
      clientName: "BrasilRP/1.0.0",
      // Evita restaurar players e estados de voz antigos após reinicializações.
      resume: false,
      voiceConnection: {
        timeout: 20000,
        maxReconnectAttempts: 5,
        reconnectDelay: 5000,
        autoReconnect: true,
      },
      node: {
        // TriniumHost é o nó preferencial; CrateHost funciona como reserva.
        selectionStrategy: "priority",
        avoidUnhealthyNodes: true,
        maxCpuLoad: 80,
        maxMemoryUsage: 90,
        autoMovePlayers: true,
      },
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

  // Moonlink 5.2.0 pode retornar null após esgotar as tentativas HTTP,
  // mesmo quando o PATCH do player falhou. Não marque a conexão como pronta
  // sem uma confirmação real do Lavalink.
  const guardedRests = new WeakSet();
  client.manager.on("nodeCreate", (node) => {
    if (!node?.rest || guardedRests.has(node.rest)) return;
    guardedRests.add(node.rest);

    const originalUpdatePlayer = node.rest.updatePlayer.bind(node.rest);
    node.rest.updatePlayer = async (guildId, data, noReplace) => {
      const result = await originalUpdatePlayer(guildId, data, noReplace);
      if (result == null) {
        const error = new Error(
          "O nó " + node.identifier +
          " não confirmou o PATCH do player para o servidor " + guildId +
          ". Consulte as tentativas HTTP anteriores."
        );
        error.code = "LAVALINK_PLAYER_UPDATE_UNCONFIRMED";
        throw error;
      }
      return result;
    };
  });

  client.on("raw", (packet) => {
    if (packet.t === "VOICE_STATE_UPDATE" || packet.t === "VOICE_SERVER_UPDATE") {
      client.manager.packetUpdate(packet);
    }
  });

  client.manager.on("nodeConnected", (node) => {
    console.info(`[LAVALINK] Nó conectado: ${node.identifier} session=${node.sessionId}`);
  });
  client.manager.on("nodeReady", (node) => {
    console.info(`[LAVALINK] Nó pronto para reprodução: ${node.identifier} v${node.version || "desconhecida"}`);
  });
  client.manager.on("nodeReconnecting", (node, attempt) => {
    console.warn(`[LAVALINK] Reconexão ${attempt} do nó ${node.identifier}.`);
  });
  client.manager.on("nodeReconnect", (node) => {
    console.info(`[LAVALINK] Nó reconectado: ${node.identifier}`);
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
  client.manager.on("playersMoved", (players, oldNode, newNode) => {
    console.warn(`[LAVALINK] Failover: ${players.length} player(s) movido(s) de ${oldNode.identifier} para ${newNode.identifier}.`);
  });
  client.manager.on("playersOrphaned", (players, deadNode) => {
    console.error(`[LAVALINK] ${players.length} player(s) ficaram sem nó após a falha de ${deadNode.identifier}.`);
  });
  client.manager.on("playerSwitchedNode", (player, oldNode, newNode) => {
    console.info(`[LAVALINK] Player do servidor ${player.guildId} transferido de ${oldNode.identifier} para ${newNode.identifier}.`);
  });
  client.manager.on("debug", (message) => {
    if (typeof message === "string" && message.includes("Failed to send voice update")) {
      console.warn("[LAVALINK] Falha no handshake de voz:", message);
    }
  });

  client.manager.init(client.user.id);
};
