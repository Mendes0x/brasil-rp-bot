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
const REGISTRATION_URL = "https://brasil-rp.brasilrp.workers.dev/?register=1";

module.exports = {
  data: new SlashCommandBuilder()
    .setName("registrar-se")
    .setDescription("Publica o painel de criação de cidadania neste canal.")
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
      .setDescription(
        [
          "Ainda não possui uma cidadania no Brasil RP?",
          "Acesse o formulário pelo botão abaixo e crie sua conta diretamente no portal.",
          "",
          "**Você precisará informar:**",
          "• E-mail",
          "• Nome completo do personagem",
          "• Senha",
          "• Confirmação da senha",
          "",
          "Após concluir o cadastro, sua cidadania será criada no site e você poderá acessar a Área do Cidadão."
        ].join("\n")
      )
      .setFooter({ text: "BRASIL RP • PORTAL DA REPÚBLICA" });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel("Criar minha cidadania")
        .setStyle(ButtonStyle.Link)
        .setURL(REGISTRATION_URL)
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
