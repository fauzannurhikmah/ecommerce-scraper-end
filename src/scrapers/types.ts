// src/scrapers/types.ts
export type Review = {
    id?: string;
    author?: string | null;
    rating: number;
    content: string;
    createdAt?: string | Date | null;
};

export type Seller = {
    id?: string;
    name?: string;
    rating?: number | null;
    followerCount?: number | null;
    url?: string;
    affiliateCommission?: number | null;
};

export type LiveSession = {
    isLive: boolean;
    platform?: string;
    viewers?: number | null;
    startedAt?: string | Date | null;
    sessionUrl?: string | null;
};

export type ScrapeResult = {
    platform: "shopee";
    externalId: string;
    title: string;
    price: number | null;
    currency?: string | null;
    rating?: number | null;
    ratingCount?: number | null;
    soldCount?: number | null;
    url: string;
    images: string[];
    description?: string | null;
    category?: string | null;
    seller?: Seller | null;
    reviews?: Review[];
    metadata?: Record<string, unknown> | null;
    live?: LiveSession | null;
    raw?: any; // raw debug payload (optional, remove in prod)
};
