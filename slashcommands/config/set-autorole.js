const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} = require("discord.js");
const { getData, setData } = require("../../Events/Client/dbManager");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("cargo-automatico")
    .setDescription("Configure a atribuição automática de cargos.")
    .addSubcommand((cmd) =>
      cmd
        .setName("adicionar")
        .setDescription("Adicione um cargo à atribuição automática.")
        .addStringOption((o) =>
          o.setName("tipo").setDescription("Escolha quem receberá o cargo.").setRequired(true).addChoices(
            { name: "Usuários", value: "users" }, // must match the "users" key in the data object
            { name: "Robôs", value: "bots" },
          ),
        )
        .addRoleOption((o) =>
          o.setName("cargo").setDescription("Selecione o cargo.").setRequired(true),
        ),
    )
    .addSubcommand((cmd) =>
      cmd
        .setName("remover")
        .setDescription("Remova um cargo da atribuição automática.")
        .addStringOption((o) =>
          o.setName("tipo").setDescription("Escolha quem receberá o cargo.").setRequired(true).addChoices(
            { name: "Usuários", value: "users" }, // must match the "users" key in the data object
            { name: "Robôs", value: "bots" },
          ),
        )
        .addRoleOption((o) =>
          o.setName("cargo").setDescription("Selecione o cargo.").setRequired(true),
        ),
    )
    .addSubcommand((cmd) =>
      cmd.setName("mostrar").setDescription("Veja os cargos configurados."),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles), // only members who can manage roles see/use this command
  async execute(interaction) {
    await interaction.deferReply();

    const sub = interaction.options.getSubcommand(); // which subcommand was used: add / delete / show
    const guild = interaction.guild;
    const botMember = guild.members.me;
    const userMember = await guild.members.fetch(interaction.user.id).catch(() => null);

    const data = getData("autorole", guild.id) || {
      users: [], // default structure if no config exists yet for this guild
      bots: [],
    };

    if (sub === "adicionar") {
      const type = interaction.options.getString("tipo"); // "users" or "bots"
      const role = interaction.options.getRole("cargo");

      if (role.id === guild.id) {
        return interaction.editReply("❌ Você não pode usar o cargo @everyone."); // @everyone's ID equals the guild ID
      }

      if (role.position >= botMember.roles.highest.position) {
        return interaction.editReply(
          "❌ Não posso gerenciar este cargo porque ele está acima do meu cargo mais alto.", // bot can't assign roles higher than its own
        );
      }

      if (!userMember || role.position >= userMember.roles.highest.position) {
        return interaction.editReply(
          "❌ Você não pode configurar este cargo porque ele está acima do seu cargo mais alto.", // prevent privilege escalation
        );
      }

      if (role.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.editReply(
          "❌ Não é permitido configurar cargos com a permissão de Administrador.", // safety check, never auto-assign admin
        );
      }

      if (data[type].includes(role.id)) {
        return interaction.editReply("❌ Esse cargo já está configurado.");
      }

      data[type].push(role.id);
      setData("autorole", guild.id, data); // persist the updated config

      const embed = new EmbedBuilder()
        .setColor("Green")
        .setTitle("✅ Cargo automático adicionado")
        .setDescription(`O cargo ${role} foi adicionado à categoria **${type === "users" ? "usuários" : "robôs"}**.`)
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === "remover") {
      const type = interaction.options.getString("tipo");
      const role = interaction.options.getRole("cargo");

      if (!data[type].includes(role.id)) {
        return interaction.editReply("❌ Esse cargo não está configurado.");
      }

      data[type] = data[type].filter((r) => r !== role.id); // remove the role from the list
      setData("autorole", guild.id, data);

      const embed = new EmbedBuilder()
        .setColor("Red")
        .setTitle("🗑️ Cargo automático removido")
        .setDescription(`O cargo ${role} foi removido da categoria **${type === "users" ? "usuários" : "robôs"}**.`)
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    if (sub === "mostrar") {
      const usersRoles =
        data.users.length > 0
          ? data.users.map((id) => `<@&${id}>`).join("\n") // mention each configured role
          : "Nenhum cargo configurado.";

      const botsRoles =
        data.bots.length > 0
          ? data.bots.map((id) => `<@&${id}>`).join("\n")
          : "Nenhum cargo configurado.";

      const embed = new EmbedBuilder()
        .setColor("#5865F2")
        .setTitle("📋 Configuração de cargos automáticos")
        .addFields(
          { name: "👤 Usuários", value: usersRoles },
          { name: "🤖 Robôs", value: botsRoles },
        )
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }
  },
};
