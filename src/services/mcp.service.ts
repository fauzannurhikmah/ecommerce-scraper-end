import { prisma } from "./prisma.service";

// Basic retrieval: fetch recent embeddings related to product or user and return top-k (simple cosine on JS) 
// NOTE: For scale, migrate to vector DB or pgvector + kNN.

export async function retrieveContextForProduct(productId: string, queryEmbedding: number[], k = 5) {
    // fetch embeddings for this product
    const rows = await prisma.embedding.findMany({ where: { meta: { path: ["productId"], equals: productId } } });
    // compute cosine in JS
    const scored = rows.map(r => {
        const vec = r.vector as number[];
        const dot = vec.reduce((s, v, i) => s + v * (queryEmbedding[i] ?? 0), 0);
        const magA = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
        const magB = Math.sqrt(queryEmbedding.reduce((s, v) => s + v * v, 0));
        const cos = magA && magB ? dot / (magA * magB) : 0;
        return { id: r.id, cos, meta: r.meta, vector: vec };
    }).sort((a, b) => b.cos - a.cos).slice(0, k);
    return scored;
}

export async function addConversationMemory(source: string, text: string, embedding: number[]) {
    return prisma.embedding.create({ data: { source, vector: { set: embedding }, meta: { source } } });
}
