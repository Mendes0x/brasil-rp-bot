"use strict";

const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require("discord.js");

const SITE_ORIGIN = "https://brasil-rp.brasilrp.workers.dev";
const NOTIFICATIONS_ENDPOINT = SITE_ORIGIN + "/api/discord/notifications";
const CHANNEL_ID = "1582644103005339658";
const ALLOWED_GUILD_ID = "1553816565223530606";
const POLL_INTERVAL = 30_000;

const EVENT_LABELS = {
  government_notice: "COMUNICADO OFICIAL",
  supreme_court: "SUPREMO TRIBUNAL FEDERAL",
  legislation: "LEGISLAÇÃO",
  health_network: "REDE DE SAÚDE",
  government_department: "ÓRGÃO PÚBLICO",
  supreme_court_appointment: "COMPOSIÇÃO DO STF",
  supreme_court_change: "COMPOSIÇÃO DO STF",
  presidency: "PRESIDÊNCIA DA REPÚBLICA",
  presidential_publication: "PUBLICAÇÃO PRESIDENCIAL",
};

function buildNotificationEmbed(item) {
  const label = EVENT_LABELS[item.event_type] || "ATUALIZAÇÃO OFICIAL";
  const title = String(item.title || "Atualização do portal").slice(0, 256);
  const description = String(item.body || "Uma nova atualização foi publicada no portal oficial.").slice(0, 4096);
  const embed = new EmbedBuilder()
    .setColor(0x1D4ED8)
    .setAuthor({ name: "BRASIL RP • PORTAL OFICIAL" })
    .setTitle(title)
    .setDescription(description)
    .addFields(
      { name: "CATEGORIA", value: label, inline: true },
      { name: "ORIGEM", value: "Portal Oficial do Brasil RP", inline: true },
    )
    .setFooter({ text: "BRASIL RP • Comunicação oficial" });

  const createdAt = item.created_at ? new Date(item.created_at) : new Date();
  if (!Number.isNaN(createdAt.getTime())) embed.setTimestamp(createdAt);
  if (typeof item.url === "string" && item.url.startsWith("https://brasil-rp.brasilrp.workers.dev/")) {
    embed.setURL(item.url);
  }
  return embed;
}

function buildNotificationComponents(item) {
  const isStf = ["supreme_court", "supreme_court_appointment", "supreme_court_change"].includes(item.event_type);
  const destination = isStf
    ? SITE_ORIGIN + "/noticias/#justica"
    : (typeof item.url === "string" && item.url.startsWith(SITE_ORIGIN + "/") ? item.url : SITE_ORIGIN + "/");
  const label = isStf ? "Ver notícias do STF" : "Abrir no portal";
  const button = new ButtonBuilder()
    .setLabel(label)
    .setStyle(ButtonStyle.Link)
    .setURL(destination);
  return [new ActionRowBuilder().addComponents(button)];
}

async function fetchNotifications(secret) {
  const response = await fetch(NOTIFICATIONS_ENDPOINT, {
    method: "GET",
    headers: { "x-bot-status-secret": secret, accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Portal respondeu HTTP " + response.status);
  const data = await response.json();
  return Array.isArray(data.items) ? data.items : [];
}

async function acknowledgeNotifications(secret, ids) {
  if (!ids.length) return;
  const response = await fetch(NOTIFICATIONS_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-bot-status-secret": secret,
    },
    body: JSON.stringify({ ids }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Confirmação do portal retornou HTTP " + response.status);
}

module.exports = function startWebsiteNotifications(client) {
  const secret = process.env.WEBSITE_STATUS_SECRET || "";
  if (secret.length < 32) {
    console.warn("[SITE-NOTIFICATIONS] Integração desativada: WEBSITE_STATUS_SECRET não configurado.");
    return;
  }

  let running = false;
  let channelPromise = null;

  async function deliverPendingNotifications() {
    if (running) return;
    running = true;
    try {
      const guild = client.guilds.cache.get(ALLOWED_GUILD_ID);
      if (!guild) throw new Error("Servidor oficial não está disponível.");
      if (!channelPromise) {
        channelPromise = client.channels.fetch(CHANNEL_ID).catch((error) => {
          channelPromise = null;
          throw error;
        });
      }
      const channel = await channelPromise;
      if (!channel || channel.guildId !== ALLOWED_GUILD_ID || !channel.isTextBased() || typeof channel.send !== "function") {
        channelPromise = null;
        throw new Error("Canal de notificações inválido ou inacessível.");
      }

      const items = await fetchNotifications(secret);
      if (!items.length) return;

      const deliveredIds = [];
      for (const item of items) {
        if (!item || typeof item.id !== "string") continue;
        const embed = buildNotificationEmbed(item);
        try {
          await channel.send({
            embeds: [embed],
            components: buildNotificationComponents(item),
            allowedMentions: { parse: [] },
          });
          deliveredIds.push(item.id);
        } catch (error) {
          console.error("[SITE-NOTIFICATIONS] Falha ao publicar no Discord:", error?.code || error?.name || "Error");
          break;
        }
      }

      if (deliveredIds.length) {
        await acknowledgeNotifications(secret, deliveredIds);
        console.info(`[SITE-NOTIFICATIONS] ${deliveredIds.length} notificação(ões) enviada(s).`);
      }
    } catch (error) {
      console.warn("[SITE-NOTIFICATIONS] Não foi possível sincronizar o portal:", error?.message || error?.name || "Error");
    } finally {
      running = false;
    }
  }

  void deliverPendingNotifications();
  setInterval(deliverPendingNotifications, POLL_INTERVAL);
};
