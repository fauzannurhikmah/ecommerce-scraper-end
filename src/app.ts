// src/app.ts
import { Elysia } from "elysia";
import { swagger } from "@elysiajs/swagger";
import { cors } from "@elysiajs/cors";
import scrapeRouter from "./routes/scrape";
import analyticsRouter from "./routes/analytics";
import productRouter from "./routes/product";
import { PORT } from "./config/env";

const app = new Elysia()
    .use(cors())
    .use(swagger({ documentation: { info: { title: "Ecom Scraper API", version: "1.0.0" } } }))
    .group("/api", (app) => app.use(scrapeRouter).use(analyticsRouter).use(productRouter));

app.listen(PORT);
console.log(`🚀 Elysia API listening at http://localhost:${PORT}`);
