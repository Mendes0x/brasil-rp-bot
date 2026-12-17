const {
  SlashCommandBuilder,
  EmbedBuilder,
  InteractionContextType,
} = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("info")
    .setDescription("📑 Consulte informações do Discord.")
    .setContexts(InteractionContextType.Guild) // guild only: roles and join date don't exist in DMs
    .addSubcommand((command) =>
      command
        .setName("usuario")
        .setDescription("💫 Exibe as informações de um usuário.")
        .addUserOption(
          (option) =>
            option
              .setName("alvo")
              .setDescription("🤑 Usuário sobre o qual deseja consultar informações.")
              .setRequired(false), // optional: defaults to the user who ran the command
        ),
    ),
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === "usuario") {
      await interaction.deferReply(); // fetching the member can take longer than the 3s interaction timeout

      const user = interaction.options.getUser("alvo") || interaction.user; // fall back to the command author

      const member = await interaction.guild.members
        .fetch(user.id)
        .catch(() => null); // null when the user is not in this server

      const createdAt = Math.floor(user.createdTimestamp / 1000); // Discord timestamps use seconds, not milliseconds

      const joinedAt = member?.joinedTimestamp
        ? Math.floor(member.joinedTimestamp / 1000)
        : null;

      // roles as mentions, highest first (@everyone excluded because its id equals the guild id)
      const role = member
        ? member.roles.cache
            .filter((rol) => rol.id !== interaction.guild.id)
            .sort((a, b) => b.position - a.position)
            .map((rol) => `<@&${rol.id}>`)
        : [];

      const maxRole = 15; // embed field values are limited to 1024 chars, so cap the list

      const listRole = !member
        ? "Informação indisponível"
        : role.length === 0
          ? "Nenhum cargo"
          : role.slice(0, maxRole).join(", ") +
            (role.length > maxRole
              ? `\ne mais ${role.length - maxRole} cargos` // parentheses fix: without them "+" and ">" were mixed in one expression
              : "");

      const avatar = user.displayAvatarURL({ size: 512 });

      const embed = new EmbedBuilder()
        .setColor("Red")
        .setTitle("Informações do usuário")
        .setThumbnail(avatar)
        .addFields(
          { name: "Usuário", value: user.username, inline: true },
          {
            name: "Apelido",
            value: member
              ? member.nickname || "Sem apelido"
              : "Informação indisponível",
            inline: true,
          },
          {
            name: "Tipo de conta",
            value: user.bot ? "Robô" : "Pessoa",
            inline: true,
          },
          { name: "ID do usuário", value: user.id, inline: true },
          {
            name: "Conta criada em",
            value: `<t:${createdAt}:F> (<t:${createdAt}:R>)`, // F = full date, R = relative time
            inline: true,
          },
          {
            name: "Entrou no servidor",
            value: joinedAt
              ? `<t:${joinedAt}:F> (<t:${joinedAt}:R>)`
              : "Informação indisponível",
            inline: true,
          },
          { name: `Cargos [${role.length}]`, value: listRole, inline: false },
        )
        .setFooter({
          text: `Solicitado por ${interaction.user.tag}`,
          iconURL: interaction.user.displayAvatarURL({ size: 512 }),
        })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    }
  },
};
