const fs = require("fs");
const path = require("path");
const initSqlJs = require("sql.js");

let database;

function resolvedDatabasePath() {
  return process.env.DATABASE_PATH || path.join(__dirname, "maternalcare.db");
}

function persist() {
  const databasePath = resolvedDatabasePath();
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  fs.writeFileSync(databasePath, Buffer.from(database.export()));
}

async function initDatabase() {
  const SQL = await initSqlJs({
    locateFile: (file) => path.join(process.cwd(), "node_modules", "sql.js", "dist", file)
  });
  const databasePath = resolvedDatabasePath();

  if (fs.existsSync(databasePath)) {
    database = new SQL.Database(fs.readFileSync(databasePath));
  } else {
    database = new SQL.Database();
  }

  const schemaPath = path.join(__dirname, "schema.sql");
  database.run(fs.readFileSync(schemaPath, "utf8"));
  const patientColumns = database.exec("PRAGMA table_info(patients)");
  if (patientColumns.length) {
    const columns = patientColumns[0].values.map((column) => column[1]);
    if (!columns.includes("email")) database.run("ALTER TABLE patients ADD COLUMN email TEXT");
    if (!columns.includes("password_hash")) database.run("ALTER TABLE patients ADD COLUMN password_hash TEXT");
  }
  persist();

  return database;
}

function run(sql, params = []) {
  database.run(sql, params);
  persist();
  return database.exec("SELECT last_insert_rowid() AS id")[0].values[0][0];
}

function get(sql, params = []) {
  const statement = database.prepare(sql, params);
  if (!statement.step()) {
    statement.free();
    return null;
  }

  const row = objectFromStatement(statement);
  statement.free();
  return row;
}

function all(sql, params = []) {
  const statement = database.prepare(sql, params);
  const rows = [];

  while (statement.step()) {
    rows.push(objectFromStatement(statement));
  }

  statement.free();
  return rows;
}

function objectFromStatement(statement) {
  const columns = statement.getColumnNames();
  const values = statement.get();
  return Object.fromEntries(columns.map((column, index) => [column, values[index]]));
}

module.exports = { initDatabase, run, get, all, persist };
