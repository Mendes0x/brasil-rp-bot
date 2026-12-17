const { ChannelType } = require("discord.js");

const CREATE_CHANNEL_ID = process.env.VOICE_CHANNEL_ID;
const TEMP_PREFIX = "[🔊] Temporária:";

module.exports = {
  name: "voiceStateUpdate",
  async execute(oldState, newState) {
    try {
      if (!CREATE_CHANNEL_ID) return;

      if (newState.channelId === CREATE_CHANNEL_ID && oldState.channelId !== CREATE_CHANNEL_ID) {
        const member = newState.member;
        const triggerChannel = newState.channel;
        if (!member || !triggerChannel) return;

        const channel = await newState.guild.channels.create({
          name: `${TEMP_PREFIX} ${member.user.username}`.slice(0, 100),
          type: ChannelType.GuildVoice,
          parent: triggerChannel.parentId || undefined,
          permissionOverwrites: triggerChannel.permissionOverwrites.cache.map((overwrite) => ({
            id: overwrite.id,
            allow: overwrite.allow,
            deny: overwrite.deny,
            type: overwrite.type,
          })),
        });

        try {
          await member.voice.setChannel(channel);
          console.info(`[VOICE] Canal temporário criado: ${channel.name}`);
        } catch (error) {
          console.error("[VOICE] Não foi possível mover o membro para o canal temporário:", error);
          await channel.delete().catch(() => {});
        }
      }

      if (oldState.channelId && oldState.channelId !== newState.channelId) {
        const oldChannel = oldState.channel;
        const isTemporary = oldChannel?.type === ChannelType.GuildVoice && oldChannel.name.startsWith(TEMP_PREFIX);
        if (isTemporary && oldChannel.members.size === 0) {
          await oldChannel.delete().then(() => {
            console.info(`[VOICE] Canal temporário vazio excluído: ${oldChannel.name}`);
          }).catch((error) => {
            console.warn("[VOICE] Não foi possível excluir o canal temporário:", error.message);
          });
        }
      }
    } catch (error) {
      console.error("[VOICE] Falha ao atualizar estado de voz:", error);
    }
  },
};
