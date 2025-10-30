// src/services/analysis.service.ts
import prisma from "./prisma.service";
import { classifyReviewSentiment, createEmbedding, recommendProductPromotion } from "./ai.service";
import { deterministicScore } from "./scoring";

type Snapshot = { price: number; soldCount?: number | null; capturedAt: Date };

export async function processProductAnalysis(productId: string) {
    const product = await prisma.product.findUnique({
        where: { id: productId },
        include: { reviews: true, snapshots: { orderBy: { capturedAt: "desc" }, take: 10 } }
    });

    if (!product) throw new Error("product not found");

    // 1) Sentiment classification (iterate reviews)
    const reviewsToProcess = product.reviews.filter(r => !r.sentiment);
    for (const r of reviewsToProcess) {
        try {
            const res = await classifyReviewSentiment(r.content);
            await prisma.review.update({ where: { id: r.id }, data: { sentiment: res.sentiment, sentimentMeta: res } });
        } catch (err) {
            console.error("sentiment classify fail for review", r.id, err);
        }
    }

    // 2) Embeddings (batching lightweight - sequential for now)
    const topReviewsText = product.reviews.slice(0, 20).map(r => r.content);
    for (const rev of topReviewsText) {
        try {
            const vec = await createEmbedding(rev);
            await prisma.embedding.create({ data: { source: `review:${product.id}`, vector: vec as any, meta: { productId } } });
        } catch (err) {
            console.error("embedding error", err);
        }
    }

    // 3) Determine snapshots for AI context
    const snapshots: Snapshot[] = product.snapshots.map(s => ({ price: s.price, soldCount: s.soldCount, capturedAt: s.capturedAt }));

    // 4) Ask AI for recommendation
    const rec = await recommendProductPromotion(
        { name: product.name, price: product.price, rating: product.rating, soldCount: product.soldCount },
        snapshots,
        topReviewsText
    );

    // 5) Deterministic fallback score
    const salesTrend = computeSimpleSalesTrend(snapshots); // implement below
    const detScore = deterministicScore({ price: product.price, rating: product.rating, ratingCount: product.ratingCount, salesTrend, affiliateCommission: 0 });

    // combine
    const aiScore = Math.round((rec.score * 0.6) + (detScore * 0.4));

    // 6) store
    const recJob = await prisma.recommendationJob.create({ data: { productId, status: "done", result: rec as any } });
    await prisma.product.update({ where: { id: productId }, data: { aiScore, aiMeta: { recommendation: rec, detScore } } });

    return { productId, aiScore, recJobId: recJob.id };
}

function computeSimpleSalesTrend(snapshots: Snapshot[]) {
    if (!snapshots.length) return 0;
    // simple slope: (last - first) / n
    const n = snapshots.length;
    const first = snapshots[n - 1];
    const last = snapshots[0];
    if (!first || !last || !first.soldCount || !last.soldCount) return 0;
    return ((last.soldCount ?? 0) - (first.soldCount ?? 0)) / Math.max(1, n - 1);
}
