// src/jobs/queue.ts
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { REDIS_URL } from "../config/env";

const connection = new IORedis(REDIS_URL);

export const analysisQueue = new Queue("analysis", { connection });
export const scrapeQueue = new Queue("scrape", { connection });

// helpers
export async function enqueueAnalysis(productId: string) {
    await analysisQueue.add("analyze-product", { productId }, { attempts: 3, backoff: { type: "exponential", delay: 2000 } });
}

export async function enqueueScrape(url: string, platform: string) {
    await scrapeQueue.add("scrape-page", { url, platform }, { attempts: 3, backoff: { type: "exponential", delay: 2000 } });
}
