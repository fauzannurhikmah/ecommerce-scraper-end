// src/test/mockOpenAI.ts
export const mockClassifyReviewSentiment = async (text: string) => {
    const lc = text.toLowerCase();
    if (lc.includes("good") || lc.includes("excellent") || lc.includes("love")) return { sentiment: "positive", reason: "keywords" };
    if (lc.includes("bad") || lc.includes("terrible") || lc.includes("hate")) return { sentiment: "negative", reason: "keywords" };
    return { sentiment: "neutral", reason: "no keywords" };
};

export const mockCreateEmbedding = async (text: string) => {
    // deterministic pseudo-embedding for tests
    return Array.from({ length: 1536 }).map((_, i) => Math.sin((i + text.length) % 100) * 0.001);
};

export const mockRecommendProductPromotion = async () => ({
    score: 70,
    reasons: ["good rating", "growing sales"],
    recommended_audiences: [{ age_range: "25-34", gender: "mixed", interests: ["tech", "gaming"] }],
    actionable_tactics: ["run flash sale", "influencer review"]
});
