const {
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");
const { getData, setData } = require("../Client/dbManager");

const GLOBAL_KEY = "GLOBAL";
const ALLOWED_GUILD_ID = "1553816565223530606";
const CITIZEN_ROLE_ID = "1553825293347586128";
const SITE_ORIGIN = "https://brasil-rp.brasilrp.workers.dev";
const REGISTRATION_ENDPOINT = SITE_ORIGIN + "/api/discord/register";

async function handleCitizenRegistration(interaction) {
  if (interaction.isButton() && interaction.customId === "br_register_open") {
    if (!interaction.inGuild() || interaction.guildId !== ALLOWED_GUILD_ID) {
      await interaction.reply({
        content: "Este painel só funciona no servidor oficial do Brasil RP.",
        flags: MessageFlags.Ephemeral,
      });
      return true;
    }

    const modal = new ModalBuilder()
      .setCustomId("br_register_modal")
      .setTitle("Criar cidadania • Brasil RP")
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("email")
            .setLabel("E-mail para cadastro")
            .setStyle(TextInputStyle.Short)
            .setPlaceholder("voce@email.com")
            .setMaxLength(254)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("fullName")
            .setLabel("Nome completo do personagem")
            .setStyle(TextInputStyle.Short)
            .setPlaceholder("Nome e sobrenome")
            .setMinLength(3)
            .setMaxLength(120)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("password")
            .setLabel("Senha (mínimo de 10 caracteres)")
            .setStyle(TextInputStyle.Short)
            .setMinLength(10)
            .setMaxLength(128)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("confirmPassword")
            .setLabel("Confirmar senha")
            .setStyle(TextInputStyle.Short)
            .setMinLength(10)
            .setMaxLength(128)
            .setRequired(true)
        )
      );

    await interaction.showModal(modal);
    return true;
  }

  if (!interaction.isModalSubmit() || interaction.customId !== "br_register_modal") {
    return false;
  }

  if (!interaction.inGuild() || interaction.guildId !== ALLOWED_GUILD_ID) {
    await interaction.reply({
      content: "O registro só pode ser concluído no servidor oficial do Brasil RP.",
      flags: MessageFlags.Ephemeral,
    });
    return true;
  }

  if (interaction.user.bot) {
    await interaction.reply({ content: "Contas de bot não podem criar cidadania.", flags: MessageFlags.Ephemeral });
    return true;
  }

  const email = interaction.fields.getTextInputValue("email").trim().toLowerCase();
  const fullName = interaction.fields.getTextInputValue("fullName").trim().replace(/\s+/g, " ");
  let password = interaction.fields.getTextInputValue("password");
  let confirmPassword = interaction.fields.getTextInputValue("confirmPassword");

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    await interaction.reply({ content: "Informe um endereço de e-mail válido.", flags: MessageFlags.Ephemeral });
    return true;
  }
  if (fullName.length < 3 || fullName.length > 120) {
    await interaction.reply({ content: "O nome do personagem deve ter entre 3 e 120 caracteres.", flags: MessageFlags.Ephemeral });
    return true;
  }
  if (password.length < 10 || password.length > 128) {
    await interaction.reply({ content: "A senha deve ter entre 10 e 128 caracteres.", flags: MessageFlags.Ephemeral });
    return true;
  }
  if (password !== confirmPassword) {
    password = "";
    confirmPassword = "";
    await interaction.reply({ content: "As senhas não coincidem. Abra o formulário e tente novamente.", flags: MessageFlags.Ephemeral });
    return true;
  }

  const websiteSecret = process.env.WEBSITE_STATUS_SECRET || "";
  if (websiteSecret.length < 32) {
    password = "";
    confirmPassword = "";
    await interaction.reply({
      content: "A integração segura com o portal não está configurada. Avise a administração.",
      flags: MessageFlags.Ephemeral,
    });
    return true;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const payload = { email, fullName, password, confirmPassword };
    const response = await fetch(REGISTRATION_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "origin": SITE_ORIGIN,
        "x-bot-status-secret": websiteSecret,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });

    // Do not retain credentials in the payload object after serialization.
    payload.email = "";
    payload.password = "";
    payload.confirmPassword = "";
    password = "";
    confirmPassword = "";

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      await interaction.editReply({
        content: data.error || "Não foi possível concluir o cadastro. Tente novamente.",
      });
      return true;
    }

    if (!data.handoffToken || !data.citizen?.citizenNumber) {
      await interaction.editReply({
        content: "A cidadania foi processada, mas não foi possível gerar seu acesso ao site. Entre com seu número de cidadão e senha.",
      });
      return true;
    }

    let citizenRoleAssigned = false;
    try {
      const guild = interaction.guild;
      const role = await guild.roles.fetch(CITIZEN_ROLE_ID);
      if (!role) throw new Error("CITIZEN_ROLE_NOT_FOUND");
      if (!role.editable) throw new Error("CITIZEN_ROLE_NOT_MANAGEABLE");

      const member = await guild.members.fetch(interaction.user.id);
      if (!member.roles.cache.has(CITIZEN_ROLE_ID)) {
        await member.roles.add(role, "Cidadania criada pelo portal Brasil RP");
      }
      citizenRoleAssigned = true;
    } catch (error) {
      console.error("[REGISTRATION] Não foi possível atribuir o cargo de cidadão:", error?.code || error?.name || "Error");
    }

    const accessUrl = SITE_ORIGIN + "/#br-claim=" + encodeURIComponent(data.handoffToken);
    const embed = new EmbedBuilder()
      .setColor(citizenRoleAssigned ? 0x238B57 : 0xD99A24)
      .setTitle("CIDADANIA CRIADA")
      .setDescription(
        "Seu registro foi salvo no portal Brasil RP. Use o botão abaixo para ativar sua sessão e abrir a Área do Cidadão com seus dados carregados."
      )
      .addFields(
        { name: "Nome do personagem", value: String(data.citizen.fullName || fullName).slice(0, 120), inline: true },
        { name: "Número de cidadão", value: String(data.citizen.citizenNumber), inline: true },
        { name: "Cargo no Discord", value: citizenRoleAssigned ? "Cargo **Cidadão** atribuído automaticamente." : "A cidadania foi criada, mas não consegui atribuir o cargo automaticamente. Avise a administração.", inline: false }
      )
      .setFooter({ text: "O link é individual, de uso único e expira em 10 minutos." });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel("Abrir minha Área do Cidadão")
        .setStyle(ButtonStyle.Link)
        .setURL(accessUrl)
    );

    await interaction.editReply({
      embeds: [embed],
      components: [row],
      allowedMentions: { parse: [] },
    });
    return true;
  } catch (error) {
    // Never log interaction fields, passwords, request bodies or the handoff URL.
    console.error("[REGISTRATION] Falha na integração com o portal:", error?.name || "Error");
    await interaction.editReply({
      content: "Não foi possível conectar ao portal agora. Nenhuma senha foi enviada em mensagens. Tente novamente em instantes.",
    }).catch(() => null);
    return true;
  }
}

module.exports = {
  name: "interactionCreate",
  async execute(interaction, client) {
    try {
      if (await handleCitizenRegistration(interaction)) return;
    } catch (error) {
      console.error("[REGISTRATION] Falha ao processar interação de cadastro:", error?.name || "Error");
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: "Não foi possível abrir ou concluir o formulário de registro.",
          flags: MessageFlags.Ephemeral,
        }).catch(() => null);
      }
      return;
    }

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
          const expiresText = Number.isFinite(expiresAt) && expiresAt > 0
            ? `<t:${Math.floor(expiresAt / 1000)}:R> (<t:${Math.floor(expiresAt / 1000)}:F>)`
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
          return interaction.reply({ embeds: [blockedEmbed], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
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
          await interaction.followUp({ embeds: [errorEmbed], flags: MessageFlags.Ephemeral });
        } else {
          await interaction.reply({ embeds: [errorEmbed], flags: MessageFlags.Ephemeral });
        }
      } catch (replyError) {
        console.error("[COMMAND] Também não foi possível enviar a resposta de erro:", replyError);
      }
    }
  },
};
