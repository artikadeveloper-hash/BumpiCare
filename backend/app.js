const path = require("path");
const express = require("express");
const helmet = require("helmet");
const authRoutes = require("./routes/auth");
const patientRoutes = require("./routes/patients");

function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/config", (_request, response) => {
    response.json({
      supabaseUrl: process.env.SUPABASE_URL || "",
      supabasePublishableKey:
        process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || ""
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/patients", patientRoutes);

  app.use(express.static(path.join(__dirname, "..", "frontend")));

  app.get("/{*path}", (request, response, next) => {
    if (request.path.startsWith("/api/")) return next();
    response.sendFile(path.join(__dirname, "..", "frontend", "index.html"));
  });

  app.use((error, _request, response, _next) => {
    console.error(error);
    response.status(500).json({ message: "Terjadi kesalahan pada server" });
  });

  return app;
}

module.exports = { createApp };
