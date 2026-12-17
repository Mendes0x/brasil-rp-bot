const {
  SlashCommandBuilder,
  EmbedBuilder,
  AttachmentBuilder,
} = require("discord.js");
const Canvas = require("canvas");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("amor")
    .setDescription("Descubra seu nível de compatibilidade amorosa com outra pessoa.")
    .addUserOption((option) =>
      option
        .setName("usuario")
        .setDescription("Pessoa com quem deseja calcular a compatibilidade.")
        .setRequired(true),
    ),

  async execute(interaction) {
    await interaction.deferReply();

    try {
      const target = interaction.options.getUser("usuario");
      const lovnum = Math.floor(Math.random() * 100) + 1;
      const canvas = Canvas.createCanvas(700, 250);
      const ctx = canvas.getContext("2d");

      const background = ctx.createLinearGradient(0, 0, 700, 250);
      background.addColorStop(0, "#24142f");
      background.addColorStop(0.5, "#61294f");
      background.addColorStop(1, "#24142f");
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      for (let i = 0; i < 42; i += 1) {
        const x = (i * 137 + 31) % canvas.width;
        const y = (i * 67 + 19) % canvas.height;
        ctx.globalAlpha = 0.12 + ((i % 4) * 0.04);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(x, y, i % 5 === 0 ? 2 : 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      const drawHeart = (x, y, scale, color) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.beginPath();
        ctx.moveTo(0, 18);
        ctx.bezierCurveTo(-48, -12, -30, -48, 0, -25);
        ctx.bezierCurveTo(30, -48, 48, -12, 0, 18);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.restore();
      };

      drawHeart(350, 132, 1.55, "rgba(255, 105, 160, 0.22)");
      drawHeart(350, 132, 1.05, "rgba(255, 182, 205, 0.18)");

      const createFallbackAvatar = (name) => {
        const fallback = Canvas.createCanvas(256, 256);
        const fallbackCtx = fallback.getContext("2d");
        const gradient = fallbackCtx.createLinearGradient(0, 0, 256, 256);
        gradient.addColorStop(0, "#87436f");
        gradient.addColorStop(1, "#342044");
        fallbackCtx.fillStyle = gradient;
        fallbackCtx.fillRect(0, 0, 256, 256);
        fallbackCtx.fillStyle = "#ffffff";
        fallbackCtx.font = "bold 112px Arial";
        fallbackCtx.textAlign = "center";
        fallbackCtx.textBaseline = "middle";
        fallbackCtx.fillText((name || "?").trim().charAt(0).toUpperCase(), 128, 132);
        return fallback;
      };

      const loadAvatar = async (user) => {
        const url = user.displayAvatarURL({
          extension: "png",
          size: 256,
          forceStatic: true,
        });

        try {
          return await Canvas.loadImage(url);
        } catch (error) {
          console.warn(`Não foi possível carregar o avatar de ${user.id}; usando avatar local.`, error.message);
          return createFallbackAvatar(user.username);
        }
      };

      // Se o CDN do Discord limitar a requisição, o comando usa um avatar local.
      const [avatar, targetAvatar] = await Promise.all([
        loadAvatar(interaction.user),
        loadAvatar(target),
      ]);

      const drawCircleAvatar = (img, x, y, size) => {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 4;
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, size / 2 + 5, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, x, y, size, size);
        ctx.restore();
      };

      drawCircleAvatar(avatar, 42, 27, 166);
      drawCircleAvatar(targetAvatar, 492, 27, 166);

      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 43px Arial";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(75, 20, 55, 0.75)";
      ctx.lineWidth = 7;
      ctx.strokeText(`${lovnum}%`, 350, 125);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(`${lovnum}%`, 350, 125);
      ctx.restore();

      ctx.font = "bold 13px Arial";
      ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
      ctx.textAlign = "center";
      ctx.fillText("COMPATIBILIDADE", 350, 163);

      const attachment = new AttachmentBuilder(canvas.toBuffer("image/png"), {
        name: "love.png",
      });

      const embed = new EmbedBuilder()
        .setColor("#d85b91")
        .setImage("attachment://love.png");

      await interaction.editReply({
        content: `❤️ A compatibilidade entre ${interaction.user} e ${target} é de **${lovnum}%**`,
        embeds: [embed],
        files: [attachment],
      });
    } catch (error) {
      console.error("Erro no comando de compatibilidade:", error);

      await interaction.editReply({
        content: "Não foi possível gerar a imagem de compatibilidade agora. Tente novamente em instantes.",
        embeds: [],
        files: [],
      });
    }
  },
};
