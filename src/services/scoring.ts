// src/services/scoring.ts
export function deterministicScore(params: {
    price?: number | null;
    rating?: number | null;
    ratingCount?: number | null;
    salesTrend?: number | null; // e.g. slope
    affiliateCommission?: number | null;
}): number {
    const price = params.price ?? 0;
    const rating = params.rating ?? 3;
    const ratingCount = params.ratingCount ?? 1;
    const salesTrend = params.salesTrend ?? 0;
    const affiliateCommission = params.affiliateCommission ?? 0;

    const W_rating = 0.35;
    const W_ratingCount = 0.15;
    const W_salesTrend = 0.30;
    const W_price = 0.10;
    const W_aff = 0.10;

    const ratingScore = Math.max(0, Math.min(1, rating / 5));
    const ratingCountScore = Math.min(1, Math.log10(ratingCount + 1) / 5);
    const salesTrendScore = Math.tanh(salesTrend) * 0.5 + 0.5;
    const priceScore = 1 - Math.min(price / 1000000, 1);
    const affScore = Math.min(affiliateCommission, 0.5) * 2;

    const raw = ratingScore * W_rating + ratingCountScore * W_ratingCount + salesTrendScore * W_salesTrend + priceScore * W_price + affScore * W_aff;
    return Math.round(raw * 100);
}
