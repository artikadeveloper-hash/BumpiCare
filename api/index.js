const { initDatabase } = require("../database/db");
const { createApp } = require("../backend/app");

let app;
let databaseReady = false;

module.exports = async function handler(request, response) {
  const requestPath = (request.url || "").split("?")[0];
  const isWhatsAppOtpRequest = requestPath.includes("/api/auth/whatsapp/");
  const isConfigRequest = requestPath === "/api/config";

  if (!app) {
    process.env.DATABASE_PATH = "/tmp/maternalcare.db";
    app = createApp();
  }

  if (!databaseReady && !isWhatsAppOtpRequest && !isConfigRequest) {
    await initDatabase();
    databaseReady = true;
  }

  return app(request, response);
};
