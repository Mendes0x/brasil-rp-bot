"use strict";
const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require("discord.js");
const { getData, setData } = require("../../Events/Client/dbManager");
const { createEmbed, COLORS } = require("../../utils/ui");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("antiraid")
    .setDescription("Configure a proteção contra raids e ações destrutivas.")
    .addSubcommand((s) => s.setName("ativar").setDescription("Ativa a proteção antiraid e antinuke."))
    .addSubcommand((s) => s.setName("desativar").setDescription("Desativa a proteção automática."))
    .addSubcommand((s) => s.setName("status").setDescription("Mostra o estado e os limites da proteção."))
    .addSubcommand((s) => s.setName("limites").setDescription("Ajusta o limite de entradas para detectar uma raid.")
      .addIntegerOption((o) => o.setName("entradas").setDescription("Quantidade de entradas (3 a 20).").setMinValue(3).setMaxValue(20).setRequired(true))
      .addIntegerOption((o) => o.setName("janela").setDescription("Janela de detecção em segundos (5 a 30).").setMinValue(5).setMaxValue(30).setRequired(true))
      .addIntegerOption((o) => o.setName("timeout").setDescription("Quarentena em minutos (1 a 60).").setMinValue(1).setMaxValue(60).setRequired(true)))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction, client) {
    if (interaction.guildId !== "1553816565223530606") {
      return interaction.reply({ content: "Este comando só funciona no servidor oficial do Brasil RP.", flags: MessageFlags.Ephemeral });
    }
    const sub = interaction.options.getSubcommand();
    const config = getData("anti-raid", interaction.guild.id) || { enabled: false, joinLimit: 5, joinWindowSeconds: 10, timeoutMinutes: 10, destructiveLimit: 3 };
    if (sub === "ativar") config.enabled = true;
    if (sub === "desativar") config.enabled = false;
    if (sub === "limites") {
      config.joinLimit = interaction.options.getInteger("entradas");
      config.joinWindowSeconds = interaction.options.getInteger("janela");
      config.timeoutMinutes = interaction.options.getInteger("timeout");
    }
    setData("anti-raid", interaction.guild.id, config);
    const active = config.enabled;
    const embed = createEmbed({
      client,
      title: sub === "status" ? "Proteção antiraid" : sub === "ativar" ? "Proteção ativada" : sub === "desativar" ? "Proteção desativada" : "Limites atualizados",
      description: "Proteção contra entrada coordenada de contas e exclusões em massa de canais/cargos.",
      color: active ? COLORS.success : COLORS.warning,
      fields: [
        { name: "ESTADO", value: active ? "Ativo" : "Desativado", inline: true },
        { name: "ENTRADAS", value: config.joinLimit + " em " + config.joinWindowSeconds + "s", inline: true },
        { name: "QUARENTENA", value: config.timeoutMinutes + " minuto(s)", inline: true },
        { name: "ANTINUKE", value: config.destructiveLimit + " exclusões em 10s", inline: true },
        { name: "REGISTROS", value: getData("logs", interaction.guild.id)?.logChannelId ? "<#" + getData("logs", interaction.guild.id).logChannelId + ">" : "Configure com /configurar-registros", inline: false }
      ],
      footer: "BRASIL RP • SEGURANÇA DO SERVIDOR"
    });
    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }
};
