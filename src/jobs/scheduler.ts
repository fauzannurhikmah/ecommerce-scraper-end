import cron from "node-cron";
import { enqueueAnalysis } from "./queue";
import { prisma } from "../services/prisma.service";

cron.schedule("0 2 * * *", async () => {
    // run every day at 02:00
    const top = await prisma.product.findMany({ orderBy: { aiScore: "desc" }, take: 100 });
    for (const p of top) enqueueAnalysis(p.id);
});
