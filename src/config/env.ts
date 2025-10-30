// src/config/env.ts
import dotenv from "dotenv";
dotenv.config();

export const PORT = Number(process.env.PORT ?? 3000);
export const DATABASE_URL = process.env.DATABASE_URL ?? "";
export const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
export const OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? "";
export const CHROMIUM_PATH = process.env.CHROMIUM_PATH ?? "/usr/bin/chromium";
export const NODE_ENV = process.env.NODE_ENV ?? "development";
