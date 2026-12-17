const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  InteractionContextType,
} = require("discord.js");

const ALLOWED_GUILD_ID = "1553816565223530606";

module.exports = {
  data: new SlashCommandBuilder()
    .setName("registrar-se")
    .setDescription("Publica o painel para criar cidadania diretamente pelo Discord.")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    if (!interaction.inGuild() || interaction.guildId !== ALLOWED_GUILD_ID) {
      return interaction.reply({
        content: "Este comando só pode ser utilizado no servidor oficial do Brasil RP.",
        ephemeral: true,
      });
    }

    if (!interaction.channel || typeof interaction.channel.send !== "function") {
      return interaction.reply({
        content: "Não consigo publicar o painel neste canal.",
        ephemeral: true,
      });
    }

    await interaction.deferReply({ ephemeral: true });

    const embed = new EmbedBuilder()
      .setColor(0x174F91)
      .setTitle("REGISTRO DE CIDADANIA")
      .setDescription([
        "Crie sua cidadania do Brasil RP sem precisar preencher o site manualmente.",
        "",
        "Clique no botão abaixo e preencha o formulário privado do Discord:",
        "• E-mail para vincular à cidadania",
        "• Nome completo do personagem",
        "• Senha",
        "• Confirmação da senha",
        "",
        "Depois do cadastro, você receberá um link individual para abrir o site já conectado à sua cidadania."
      ].join("\n"))
      .setFooter({ text: "BRASIL RP • PORTAL DA REPÚBLICA" });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("br_register_open")
        .setLabel("Registrar minha cidadania")
        .setStyle(ButtonStyle.Primary)
    );

    await interaction.channel.send({
      embeds: [embed],
      components: [row],
      allowedMentions: { parse: [] },
    });

    await interaction.editReply({
      content: `Painel de registro publicado em ${interaction.channel}.`,
    });
  },
};
