import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./lib/env.js";
import { readUser } from "./middleware/auth.js";
import { errorHandler } from "./middleware/error.js";
import { authRouter } from "./routes/auth.js";
import { businessesRouter } from "./routes/businesses.js";
import { ownerRouter } from "./routes/owner.js";
import { bookingsRouter } from "./routes/bookings.js";

export function createApp() {
  const app = express();
  app.use(cors({ origin: env.webUrl, credentials: true }));
  app.use(express.json());
  app.use(cookieParser());
  app.use(readUser);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });
  app.use("/api/auth", authRouter);
  app.use("/api/businesses", businessesRouter);
  app.use("/api/owner", ownerRouter);
  app.use("/api/bookings", bookingsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "Ruta no encontrada" });
  });
  app.use(errorHandler);
  return app;
}
