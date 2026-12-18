const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require("discord.js");
const { getData, setData } = require("../../Events/Client/dbManager");
const GLOBAL_KEY = "GLOBAL"; // single shared key, blacklist isn't per-guild
const OWNER_ID = process.env.OWNER_ID; // Owner id permission
const ID_CHANEL_LOGS = process.env.LOGS_CHANNEL_ID; // Channel id logs information

const DURATIONS = {
  "1min": { label: "1 minuto (teste)", ms: 1000 * 60 },
  "1h": { label: "1 hora", ms: 1000 * 60 * 60 },
  "5h": { label: "5 horas", ms: 1000 * 60 * 60 * 5 },
  "1w": { label: "1 semana", ms: 1000 * 60 * 60 * 24 * 7 },
  "1mo": { label: "1 mês", ms: 1000 * 60 * 60 * 24 * 30 },
  perm: { label: "Permanente", ms: null }, // no ms means it never expires
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName("lista-bloqueio")
    .setDescription("Gerencie a lista de bloqueio do bot.")
    .addSubcommand((sub) =>
      sub
        .setName("adicionar")
        .setDescription("Adicione um usuário à lista de bloqueio.")
        .addUserOption((opt) =>
          opt.setName("usuario").setDescription("Usuário que será bloqueado.").setRequired(true),
        )
        .addStringOption((opt) =>
          opt
            .setName("motivo")
            .setDescription("Motivo do bloqueio.")
            .setRequired(true)
            .setMinLength(3)
            .setMaxLength(900),
        )
        .addStringOption((opt) =>
          opt
            .setName("duracao")
            .setDescription("Por quanto tempo o bloqueio deverá durar?")
            .setRequired(true)
            .addChoices(
              { name: "🧪 1 minuto (teste)", value: "1min" },
              { name: "⏱️ 1 hora", value: "1h" },
              { name: "⏱️ 5 horas", value: "5h" },
              { name: "📅 1 semana", value: "1w" },
              { name: "📅 1 mês", value: "1mo" },
              { name: "🔒 Permanente", value: "perm" },
            ),
        )
        .addStringOption((opt) =>
          opt
            .setName("prova")
            .setDescription("Link HTTP(S) de imagem ou vídeo como prova (opcional).")
            .setMaxLength(850)
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("remover")
        .setDescription("Remova um usuário da lista de bloqueio.")
        .addUserOption((opt) =>
          opt
            .setName("usuario")
            .setDescription("Usuário que será desbloqueado.")
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("listar").setDescription("Mostre todos os usuários na lista de bloqueio."),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction, client) {
    if (interaction.user.id !== OWNER_ID) {
      return interaction.reply({
        content: `🔒 **Acesso negado**\n> Este comando é exclusivo do desenvolvedor do bot.`, // owner-only, ignores the Administrator permission check
        flags: MessageFlags.Ephemeral,
      });
    }

    const subcommand = interaction.options.getSubcommand();
    const database = getData("blacklist", GLOBAL_KEY) || {};
    database.users = database.users && typeof database.users === "object" && !Array.isArray(database.users)
      ? database.users
      : {};

    // ── ADD ────────────────────────────────────────────────
    if (subcommand === "adicionar") {
      const user = interaction.options.getUser("usuario");
      const reason = interaction.options.getString("motivo");
      const durationKey = interaction.options.getString("duracao");
      const proof = interaction.options.getString("prova") || null;

      const duration = DURATIONS[durationKey];

      if (database.users[user.id]) {
        return interaction.reply({
          content: `⚠️ **Usuário já bloqueado**\n> **${user.tag}** já está na lista de bloqueio.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (proof) {
        try {
          const parsedProof = new URL(proof);
          if (!["http:", "https:"].includes(parsedProof.protocol)) throw new Error("INVALID_PROTOCOL");
        } catch {
          return interaction.reply({
            content: `❌ **Link inválido**\n> A prova precisa ser um link válido iniciado por **http** ou **https**.`,
            flags: MessageFlags.Ephemeral,
          });
        }
      }

      const guildMember = await interaction.guild.members
        .fetch(user.id)
        .catch(() => null); // null if the user isn't in this guild
      const now = Date.now();
      const expiresAt = duration.ms ? now + duration.ms : null; // null = permanent
      const expiresText = expiresAt
        ? `<t:${Math.floor(expiresAt / 1000)}:R> (<t:${Math.floor(expiresAt / 1000)}:F>)`
        : "Nunca — 🔒 Permanente";

      database.users[user.id] = {
        reason,
        proof,
        expiresAt,
        durationLabel: duration.label,
        addedBy: interaction.user.id,
        addedAt: new Date(now).toISOString(),
      };

      setData("blacklist", GLOBAL_KEY, database);

      // ── DM to the user ──────────────────────────────────────
      try {
        const dmEmbed = new EmbedBuilder()
          .setColor(0xff0000)
          .setTitle("🚫 Você foi adicionado à lista de bloqueio")
          .setDescription(
            "Você foi bloqueado do bot e não poderá mais utilizar seus comandos.",
          )
          .addFields(
            { name: "📝 Motivo", value: reason, inline: false },
            { name: "⏳ Duração", value: duration.label, inline: true },
            { name: "📅 Expira em", value: expiresText, inline: false },
          )
          .setFooter({
            text: interaction.guild.name,
            iconURL: interaction.guild.iconURL({ dynamic: true }),
          })
          .setTimestamp();

        await user.send({ embeds: [dmEmbed] });
      } catch {} // user may have DMs closed, fail silently

      // ── Embed to the logs channel ─────────────────────────────
      const logsChannel = ID_CHANEL_LOGS
        ? await client.channels.fetch(ID_CHANEL_LOGS).catch(() => null)
        : null;
      if (logsChannel?.isTextBased()) {
        const logEmbed = new EmbedBuilder()
          .setTitle("🚫 Novo usuário na lista de bloqueio")
          .setColor("Green")
          .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
          .addFields(
            {
              name: "👤 Usuário",
              value: [
                `> **Nome:** ${user.tag}`,
                `> **ID:** \`${user.id}\``,
                `> **Menção:** <@${user.id}>`,
                `> **Conta criada em:** <t:${Math.floor(user.createdTimestamp / 1000)}:F>`,
                guildMember
                  ? `> **No servidor desde:** <t:${Math.floor(guildMember.joinedTimestamp / 1000)}:F>`
                  : `> **No servidor:** Não está neste servidor`,
              ].join("\n"),
              inline: false,
            },
            {
              name: "📋 Detalhes do bloqueio",
              value: [
                `> 📝 **Motivo:** ${reason}`,
                `> ⏳ **Duração:** ${duration.label}`,
                `> 📅 **Expira em:** ${expiresText}`,
                proof
                  ? `> 🔗 **Prova:** [Ver aqui](${proof})`
                  : `> 🔗 **Prova:** Não fornecida`,
              ].join("\n"),
              inline: false,
            },
            {
              name: "🛡️ Adicionado por",
              value: [
                `> **Nome:** ${interaction.user.tag}`,
                `> **ID:** \`${interaction.user.id}\``,
                `> **Data:** <t:${Math.floor(now / 1000)}:F>`,
              ].join("\n"),
              inline: false,
            },
          )
          .setImage(proof || null)
          .setFooter({
            text: "Sistema de lista de bloqueio",
            iconURL: client.user.displayAvatarURL(),
          })
          .setTimestamp();

        await logsChannel.send({ embeds: [logEmbed], allowedMentions: { parse: [] } }).catch((error) => {
          console.warn("[BLACKLIST] Não foi possível enviar o registro:", error?.code || error?.name || "Error");
        });
      }

      // ── Reply to the admin ─────────────────────────────────
      const responseEmbed = new EmbedBuilder()
        .setColor("Green")
        .setTitle("🚫 Usuário adicionado à lista de bloqueio")
        .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
        .addFields(
          {
            name: "👤 Usuário",
            value: [`> **Nome:** ${user.tag}`, `> **ID:** \`${user.id}\``].join(
              "\n",
            ),
            inline: false,
          },
          {
            name: "📋 Detalhes",
            value: [
              `> 📝 **Motivo:** ${reason}`,
              `> ⏳ **Duração:** ${duration.label}`,
              `> 📅 **Expira em:** ${expiresText}`,
              proof
                ? `> 🔗 **Prova:** [Ver aqui](${proof})`
                : `> 🔗 **Prova:** Não fornecida`,
            ].join("\n"),
            inline: false,
          },
        )
        .setFooter({
          text: `Adicionado por ${interaction.user.tag}`,
          iconURL: interaction.user.displayAvatarURL(),
        })
        .setTimestamp();

      return interaction.reply({ embeds: [responseEmbed], flags: MessageFlags.Ephemeral });
    }

    // ── REMOVE ────────────────────────────────────────────────
    if (subcommand === "remover") {
      const user = interaction.options.getUser("usuario");

      if (!database.users[user.id]) {
        return interaction.reply({
          content: `⚠️ **Usuário não encontrado**\n> **${user.tag}** não está na lista de bloqueio.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const previousInfo = database.users[user.id]; // keep a copy for the log/reply before deleting

      delete database.users[user.id];

      setData("blacklist", GLOBAL_KEY, database);

      // ── Embed to the logs channel ─────────────────────────────
      const logsChannel = ID_CHANEL_LOGS
        ? await client.channels.fetch(ID_CHANEL_LOGS).catch(() => null)
        : null;
      if (logsChannel?.isTextBased()) {
        const logEmbed = new EmbedBuilder()
          .setTitle("✅ Usuário removido da lista de bloqueio")
          .setColor("Green")
          .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
          .addFields(
            {
              name: "👤 Usuário",
              value: [
                `> **Nome:** ${user.tag}`,
                `> **ID:** \`${user.id}\``,
              ].join("\n"),
              inline: false,
            },
            {
              name: "📋 Bloqueio anterior",
              value: [
                `> 📝 **Motivo:** ${previousInfo.reason}`,
                `> ⏳ **Duração:** ${previousInfo.durationLabel}`,
                `> 📅 **Adicionado em:** <t:${Math.floor(new Date(previousInfo.addedAt).getTime() / 1000)}:F>`,
              ].join("\n"),
              inline: false,
            },
            {
              name: "🛡️ Removido por",
              value: [
                `> **Nome:** ${interaction.user.tag}`,
                `> **Data:** <t:${Math.floor(Date.now() / 1000)}:F>`,
              ].join("\n"),
              inline: false,
            },
          )
          .setFooter({
            text: "Sistema de lista de bloqueio",
            iconURL: client.user.displayAvatarURL(),
          })
          .setTimestamp();

        await logsChannel.send({ embeds: [logEmbed], allowedMentions: { parse: [] } }).catch((error) => {
          console.warn("[BLACKLIST] Não foi possível enviar o registro:", error?.code || error?.name || "Error");
        });
      }

      const removedEmbed = new EmbedBuilder()
        .setColor("Green")
        .setTitle("✅ Usuário removido da lista de bloqueio")
        .setThumbnail(user.displayAvatarURL({ dynamic: true }))
        .addFields(
          {
            name: "👤 Usuário",
            value: [`> **Nome:** ${user.tag}`, `> **ID:** \`${user.id}\``].join(
              "\n",
            ),
            inline: false,
          },
          {
            name: "📋 Bloqueio anterior",
            value: [
              `> 📝 **Motivo:** ${previousInfo.reason}`,
              `> ⏳ **Duração:** ${previousInfo.durationLabel}`,
            ].join("\n"),
            inline: false,
          },
        )
        .setFooter({
          text: `Removido por ${interaction.user.tag}`,
          iconURL: interaction.user.displayAvatarURL(),
        })
        .setTimestamp();

      return interaction.reply({ embeds: [removedEmbed], flags: MessageFlags.Ephemeral });
    }

    // ── LIST ─────────────────────────────────────────────────
    if (subcommand === "listar") {
      const entries = Object.entries(database.users);

      if (entries.length === 0) {
        return interaction.reply({
          content: `✅ **Lista de bloqueio vazia**\\n> Não há usuários bloqueados no momento.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const formattedEntries = entries.map(([id, rawInfo], index) => {
        const info = rawInfo && typeof rawInfo === "object" ? rawInfo : {};
        const expiresAt = Number(info.expiresAt);
        const expiresText = Number.isFinite(expiresAt) && expiresAt > 0
          ? `<t:${Math.floor(expiresAt / 1000)}:R>`
          : "🔒 Permanente";
        const reason = String(info.reason || "Não informado").slice(0, 800);
        const duration = String(info.durationLabel || "Não informada").slice(0, 80);
        const proof = typeof info.proof === "string" && info.proof
          ? `> 🔗 **Prova:** [Ver aqui](${info.proof.slice(0, 900)})`
          : "> 🔗 **Prova:** Não fornecida";

        return [
          `**${index + 1}.** <@${id}> — \`${id}\``,
          `> 📝 **Motivo:** ${reason}`,
          `> ⏳ **Duração:** ${duration} — Expira em: ${expiresText}`,
          proof,
        ].join("\\n");
      });

      const pages = [];
      let pageItems = [];
      let pageLength = 0;
      for (const entry of formattedEntries) {
        const addition = entry.length + (pageItems.length ? 2 : 0);
        if (pageItems.length && pageLength + addition > 3500) {
          pages.push(pageItems.join("\\n\\n"));
          pageItems = [];
          pageLength = 0;
        }
        pageItems.push(entry);
        pageLength += entry.length + (pageItems.length > 1 ? 2 : 0);
      }
      if (pageItems.length) pages.push(pageItems.join("\\n\\n"));

      let pageIndex = 0;
      const renderPage = () => new EmbedBuilder()
        .setColor(0xDC2626)
        .setTitle(`Lista de bloqueio — ${entries.length} usuário(s)`)
        .setDescription(pages[pageIndex])
        .setFooter({
          text: `Página ${pageIndex + 1}/${pages.length} • Sistema de lista de bloqueio`,
          iconURL: client.user.displayAvatarURL(),
        })
        .setTimestamp();

      const renderButtons = (disabled = false) => pages.length > 1
        ? [new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId("blacklist-page-" + interaction.id + "-prev")
              .setLabel("Anterior")
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(disabled || pageIndex === 0),
            new ButtonBuilder()
              .setCustomId("blacklist-page-" + interaction.id + "-next")
              .setLabel("Próxima")
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(disabled || pageIndex >= pages.length - 1),
          )]
        : [];

      await interaction.reply({
        embeds: [renderPage()],
        components: renderButtons(),
        flags: MessageFlags.Ephemeral,
        allowedMentions: { parse: [] },
      });

      if (pages.length > 1) {
        const reply = await interaction.fetchReply();
        const collector = reply.createMessageComponentCollector({
          componentType: ComponentType.Button,
          time: 120000,
          filter: (component) => component.user.id === interaction.user.id,
        });
        collector.on("collect", async (component) => {
          pageIndex = component.customId.endsWith("-next")
            ? Math.min(pages.length - 1, pageIndex + 1)
            : Math.max(0, pageIndex - 1);
          await component.update({
            embeds: [renderPage()],
            components: renderButtons(),
          }).catch(() => null);
        });
        collector.on("end", () => {
          interaction.editReply({ components: renderButtons(true) }).catch(() => null);
        });
      }
      return;
    }
  },
};
