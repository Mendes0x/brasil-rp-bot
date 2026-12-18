const { getData } = require("../Client/dbManager");
const antiRaid = require("../../handlers/antiRaid");

module.exports = {
  name: "guildMemberAdd",
  async execute(member) {
    await antiRaid.handleJoin(member);

    const data = getData("autorole", member.guild.id);
    if (!data) return;

    const roles = member.user.bot ? data.bots : data.users;
    if (!Array.isArray(roles) || roles.length === 0) return;

    const botMember = member.guild.members.me || await member.guild.members.fetchMe().catch(() => null);
    if (!botMember) {
      console.warn("[AUTOROLE] Não foi possível obter o membro do bot no servidor", member.guild.id);
      return;
    }

    for (const roleId of roles) {
      const role = member.guild.roles.cache.get(roleId);
      if (!role || role.id === member.guild.id) continue;
      if (role.position >= botMember.roles.highest.position) continue;
      if (role.permissions.has("Administrator")) continue;
      try {
        await member.roles.add(role, "Cargo automático configurado");
      } catch (error) {
        console.warn(`[AUTOROLE] Falha ao atribuir o cargo ${role.id} para ${member.id}:`, error.message);
      }
    }
  },
};
