const { EmbedBuilder } = require("discord.js");
const { getData, setData } = require("../Client/dbManager");
const GLOBAL_KEY = "GLOBAL";

module.exports = {
  name: "interactionCreate",
  async execute(interaction, client) {
    if (!interaction.isChatInputCommand()) return;

    const command = client.slashCommands.get(interaction.commandName);
    if (!command) {
      console.warn(`[COMMAND] Comando recebido sem handler: /${interaction.commandName}`);
      return;
    }

    try {
      const database = getData("blacklist", GLOBAL_KEY) || {};
      const users = database.users && typeof database.users === "object" ? database.users : {};
      const entry = users[interaction.user.id];

      if (entry) {
        const now = Date.now();
        const expiresAt = Number(entry.expiresAt);
        const isExpired = Number.isFinite(expiresAt) && expiresAt > 0 && now >= expiresAt;

        if (isExpired) {
          delete users[interaction.user.id];
          setData("blacklist", GLOBAL_KEY, { users });
        } else {
          const expiresText = entry.expiresAt
            ? `<t:${Math.floor(Number(entry.expiresAt) / 1000)}:R> (<t:${Math.floor(Number(entry.expiresAt) / 1000)}:F>)`
            : "Bloqueio permanente";
          const blockedEmbed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle("Acesso negado")
            .setDescription("Você está na lista de bloqueio e não pode utilizar os comandos do bot.")
            .addFields(
              { name: "Motivo", value: String(entry.reason || "Não informado").slice(0, 1024) },
              { name: "Expira em", value: expiresText },
            )
            .setFooter({ text: "Se acredita que isso é um engano, entre em contato com a administração." })
            .setTimestamp();
          return interaction.reply({ embeds: [blockedEmbed], ephemeral: true });
        }
      }

      await command.execute(interaction, client);
    } catch (error) {
      console.error(`[COMMAND] Falha em /${interaction.commandName}:`, error);
      const errorEmbed = new EmbedBuilder()
        .setColor(0xED4245)
        .setTitle("Não foi possível executar o comando")
        .setDescription("Ocorreu um erro inesperado. Tente novamente em alguns instantes.")
        .setTimestamp();

      try {
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp({ embeds: [errorEmbed], ephemeral: true });
        } else {
          await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
        }
      } catch (replyError) {
        console.error("[COMMAND] Também não foi possível enviar a resposta de erro:", replyError);
      }
    }
  },
};
