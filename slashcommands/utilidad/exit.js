const { SlashCommandBuilder } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("sair-servidor")
    .setDescription("Faça o bot sair de um servidor.")
    .addStringOption((option) =>
      option.setName("servidor").setDescription("ID do servidor.").setRequired(true),
    ),
  async execute(interaction, client) {
    const id = interaction.options.getString("servidor"); // fixed: was "ids", singular value

    if (interaction.user.id !== process.env.OWNER_ID) {
      return interaction.reply({
        content: `❌ Você não tem permissão para usar este comando.`, // owner-only command
        flags: 64, // ephemeral: only visible to the user who ran it
      });
    }

    const guild = client.guilds.cache.get(id);

    if (!guild) {
      return interaction.reply({
        content: `❌ Não estou nesse servidor.`,
        flags: 64,
      });
    }

    await guild.leave();

    interaction.reply({
      content: `✅ Saí do servidor: ${guild.name}`,
      flags: 64,
    });
  },
};
