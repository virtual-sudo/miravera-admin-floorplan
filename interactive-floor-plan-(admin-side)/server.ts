import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.disable("x-powered-by");
  app.use((_, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    next();
  });

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ limit: "2mb", extended: true }));

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "healthy",
      environment: process.env.NODE_ENV ?? "development",
      timestamp: new Date().toISOString(),
      notes: "Legacy local JSON DB endpoints were removed. Supabase is the source of truth.",
    });
  });

  // Optional ops check to remind environments to apply signup trigger migration.
  app.get("/api/security-checks", (_req, res) => {
    res.json({
      signup_trigger_required: true,
      migration_file: "supabase/company_signup_trigger.sql",
      status: "manual_verification_required",
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[CAD-Studio Server] Listening securely at http://localhost:${PORT}`);
  });
}

startServer();
