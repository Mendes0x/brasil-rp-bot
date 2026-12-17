const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
} = require("discord.js");
const { setData } = require("../../Events/Client/dbManager");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("configurar-registros")
    .setDescription("Configure o canal de registros do servidor.")
    .addChannelOption((option) =>
      option
        .setName("canal")
        .setDescription("Canal de texto onde os registros serão enviados.")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction) {
    const channel = interaction.options.getChannel("canal");

    setData("logs", interaction.guild.id, { logChannelId: channel.id });

    await interaction.reply({
      content: `✅ Canal de registros configurado: ${channel}`,
      ephemeral: true,
    });
  },
};
