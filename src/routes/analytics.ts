// src/routes/analytics.ts
import { Elysia, t } from "elysia";
import prisma from "../services/prisma.service";
import { enqueueAnalysis } from "../jobs/queue";

const router = new Elysia();

router
    .post("/analytics/analyze/:productId", async ({ params }) => {
        const productId = String(params.productId);
        await enqueueAnalysis(productId);
        return { status: "queued", productId };
    }, { params: t.Object({ productId: t.String() }) })

    .get("/analytics/product/:productId/recommend", async ({ params }) => {
        const productId = String(params.productId);
        const job = await prisma.recommendationJob.findFirst({ where: { productId }, orderBy: { createdAt: "desc" } });
        if (!job) return { ok: false, message: "no recommendation yet" };
        return { ok: true, result: job.result };
    }, { params: t.Object({ productId: t.String() }) })

    .get("/analytics/product/:productId/sentiment", async ({ params }) => {
        const productId = String(params.productId);
        const counts = await prisma.review.groupBy({ by: ["sentiment"], _count: { sentiment: true }, where: { productId } });
        return counts;
    }, { params: t.Object({ productId: t.String() }) })

    .get("/products/top", async ({ query }) => {
        const limit = Number((query as any).limit) || 20;
        const products = await prisma.product.findMany({ orderBy: { aiScore: "desc" }, take: limit });
        return products;
    }, { query: t.Object({ limit: t.Optional(t.Number()) }) });

export default router;
