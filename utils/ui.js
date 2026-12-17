"use strict";
const { EmbedBuilder } = require("discord.js");
const COLORS = Object.freeze({ primary: 0x1D4ED8, navy: 0x0F172A, accent: 0x38BDF8, success: 0x16A34A, warning: 0xD97706, danger: 0xDC2626, neutral: 0x64748B });
function createEmbed(options = {}) {
  const { client, title, description, color = COLORS.primary, fields = [], thumbnail, image, url, footer = "BRASIL RP • SISTEMA OFICIAL", author = "BRASIL RP • CENTRAL DIGITAL", timestamp = true } = options;
  const embed = new EmbedBuilder().setColor(color);
  const avatar = client?.user?.displayAvatarURL({ extension: "png", size: 64 });
  if (author) embed.setAuthor(avatar ? { name: author, iconURL: avatar } : { name: author });
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (Array.isArray(fields) && fields.length) embed.addFields(fields);
  if (thumbnail) embed.setThumbnail(thumbnail);
  if (image) embed.setImage(image);
  if (url) embed.setURL(url);
  embed.setFooter(avatar ? { text: footer, iconURL: avatar } : { text: footer });
  if (timestamp) embed.setTimestamp();
  return embed;
}
function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return "Indisponível";
  const totalSeconds = Math.floor(milliseconds / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const time = [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
  return days > 0 ? days + "d " + time : time;
}
function formatLatency(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return "Aguardando conexão";
  return Math.round(milliseconds) + " ms";
}
module.exports = { COLORS, createEmbed, formatDuration, formatLatency };
