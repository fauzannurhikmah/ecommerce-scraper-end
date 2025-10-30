// src/jobs/worker.ts
import "dotenv/config";
import { Worker } from "bullmq";
import IORedis from "ioredis";
import { REDIS_URL } from "../config/env";
import { processProductAnalysis } from "../services/analysis.service";
import prisma from "../services/prisma.service";

const connection = new IORedis(REDIS_URL);

const worker = new Worker("analysis", async job => {
    if (job.name === "analyze-product" || job.name === "default") {
        const { productId } = job.data as { productId: string };
        if (!productId) throw new Error("productId missing");
        await processProductAnalysis(productId);
    }
}, { connection, concurrency: 2 });

worker.on("completed", async job => {
    console.log("analysis completed:", job.id, job.name);
});

worker.on("failed", (job, err) => {
    console.error("job failed:", job?.id, err);
});
