const { initDatabase } = require("../database/db");
const { createApp } = require("../backend/app");

let app;

module.exports = async function handler(request, response) {
  if (!app) {
    process.env.DATABASE_PATH = "/tmp/maternalcare.db";
    await initDatabase();
    app = createApp();
  }

  return app(request, response);
};
