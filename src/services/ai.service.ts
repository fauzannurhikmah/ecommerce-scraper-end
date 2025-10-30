// src/services/ai.service.ts
import OpenAI from "openai";
import { OPENAI_API_KEY } from "../config/env";

if (!OPENAI_API_KEY) {
    console.warn("OPENAI_API_KEY not set — AI features will fail.");
}

const client = new OpenAI({ apiKey: OPENAI_API_KEY });

export type SentimentResult = { sentiment: "positive" | "neutral" | "negative"; reason?: string };

export async function classifyReviewSentiment(reviewText: string): Promise<SentimentResult> {
    const userPrompt = `Classify sentiment of the review into JSON: {"sentiment":"positive|neutral|negative","reason":"short reason"}.\nReview: """${reviewText.replace(/"/g, '\\"')}"""`;
    try {
        const resp = await client.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [{ role: "user", content: userPrompt }],
            max_tokens: 150
        });

        const content = resp.choices?.[0]?.message?.content ?? "";
        try {
            const parsed = JSON.parse(content);
            if (parsed.sentiment && ["positive", "neutral", "negative"].includes(parsed.sentiment)) {
                return { sentiment: parsed.sentiment as SentimentResult["sentiment"], reason: parsed.reason ?? "" };
            }
        } catch {
            // fallthrough
        }

        // fallback heuristics:
        const lc = content.toLowerCase();
        if (lc.includes("positive")) return { sentiment: "positive", reason: content };
        if (lc.includes("negative")) return { sentiment: "negative", reason: content };
        return { sentiment: "neutral", reason: content };
    } catch (err) {
        console.error("OpenAI sentiment error:", err);
        return { sentiment: "neutral", reason: "error" };
    }
}

export async function createEmbedding(text: string): Promise<number[]> {
    try {
        const resp = await client.embeddings.create({ model: "text-embedding-3-small", input: text });
        const vector = resp.data?.[0]?.embedding;
        if (!vector) throw new Error("No embedding returned");
        return vector;
    } catch (err) {
        console.error("createEmbedding error:", err);
        throw err;
    }
}

export type RecommendationResult = {
    score: number;
    reasons: string[];
    recommended_audiences: Array<{ age_range: string; gender: string; interests: string[] }>;
    actionable_tactics: string[];
};

export async function recommendProductPromotion(
    product: { name: string; price: number | null; rating?: number | null; soldCount?: number | null },
    snapshots: Array<{ price: number; soldCount?: number | null; capturedAt: Date }>,
    sampleReviews: string[]
): Promise<RecommendationResult> {
    const prompt = `
You are an e-commerce growth specialist. Return EXACTLY a JSON object with keys:
score (0-100), reasons (array of strings), recommended_audiences (array of {age_range, gender, interests}), actionable_tactics (array).

Product:
name: "${product.name}"
price: ${product.price ?? "null"}
rating: ${product.rating ?? "null"}
soldCount: ${product.soldCount ?? "null"}

Snapshots:
${snapshots.map(s => `- price: ${s.price}, sold: ${s.soldCount ?? "n/a"}, date: ${s.capturedAt.toISOString()}`).join("\n")}

Top reviews:
${sampleReviews.slice(0, 6).map((r, i) => `${i + 1}) ${r}`).join("\n")}

Return JSON only.
`;
    try {
        const resp = await client.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [{ role: "user", content: prompt }],
            max_tokens: 700
        });
        const content = resp.choices?.[0]?.message?.content ?? "";
        try {
            const parsed = JSON.parse(content);
            // basic validation
            if (typeof parsed.score === "number" && Array.isArray(parsed.reasons)) {
                return parsed as RecommendationResult;
            }
        } catch (e) {
            // parsing failed
            console.warn("AI returned non-JSON recommendation; falling back to default. raw:", content);
        }
        // fallback
        return {
            score: 50,
            reasons: ["fallback: AI output unparsable"],
            recommended_audiences: [{ age_range: "25-34", gender: "mixed", interests: ["general"] }],
            actionable_tactics: [content.slice(0, 300)]
        };
    } catch (err) {
        console.error("recommendProductPromotion err:", err);
        return {
            score: 50,
            reasons: ["error calling AI"],
            recommended_audiences: [{ age_range: "25-34", gender: "mixed", interests: ["general"] }],
            actionable_tactics: ["retry later"]
        };
    }
}
