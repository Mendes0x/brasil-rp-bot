const fs = require("fs");
const path = require("path");

const dbDir = path.join(process.cwd(), "database");

if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

function readDatabase(filePath) {
  if (!fs.existsSync(filePath)) return {};
  try {
    const content = fs.readFileSync(filePath, "utf8");
    if (!content.trim()) return {};
    const parsed = JSON.parse(content);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    console.error(`[DATABASE] Não foi possível ler ${path.basename(filePath)}:`, error.message);
    return {};
  }
}

module.exports = {
  getData(fileName, guildId) {
    const filePath = path.join(dbDir, `${path.basename(fileName)}.json`);
    const db = readDatabase(filePath);
    return db[guildId] ?? null;
  },

  setData(fileName, guildId, data) {
    if (!guildId || !data || typeof data !== "object" || Array.isArray(data)) {
      throw new TypeError("Parâmetros inválidos ao salvar dados.");
    }
    const safeName = path.basename(fileName);
    const filePath = path.join(dbDir, `${safeName}.json`);
    const db = readDatabase(filePath);
    db[guildId] = { ...(db[guildId] || {}), ...data };
    const tempPath = `${filePath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), "utf8");
    fs.renameSync(tempPath, filePath);
  },
};
