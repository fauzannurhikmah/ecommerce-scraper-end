// src/scrapers/shopeeScraper.ts
import { getBrowser } from "./puppeteerPool";
import { extractFromPageContext, parsePayloadToResult } from "./shopeeParser";
import type { ScrapeResult } from "./types";

type ScrapeOptions = {
    timeoutMs?: number;
    waitUntil?: "networkidle2" | "domcontentloaded" | "load";
    viewport?: { width: number; height: number };
    useIncognito?: boolean;
    extraArgs?: string[];
};

const DEFAULT_TIMEOUT = 60_000;

export async function scrapeShopeeProduct(url: string, options?: ScrapeOptions): Promise<ScrapeResult> {
    const browser = await getBrowser({ extraArgs: options?.extraArgs });
    const context = options?.useIncognito ? await browser.createIncognitoBrowserContext() : browser;
    const page = await context.newPage();
    if (options?.viewport) await page.setViewport(options.viewport);

    try {
        const wait = options?.waitUntil ?? "networkidle2";
        await Promise.race([
            page.goto(url, { waitUntil: wait, timeout: DEFAULT_TIMEOUT }),
            new Promise((_, rej) => setTimeout(() => rej(new Error("navigation timeout")), options?.timeoutMs ?? DEFAULT_TIMEOUT))
        ]);

        // give extra time to hydrate any client JS and XHRs (reviews or live info)
        try { await page.waitForTimeout(1000); } catch { }

        // extract payloads
        const payload = await extractFromPageContext(page);
        const parsed = parsePayloadToResult(payload, page.url());

        // normalize final result object
        const result: ScrapeResult = {
            platform: "shopee",
            externalId: parsed.externalId ?? `shopee:${new URL(page.url()).pathname}`,
            title: parsed.title ?? (parsed.metadata && (parsed.metadata.__meta__?.title ?? "Unknown product")),
            price: parsed.price ?? null,
            currency: parsed.currency ?? "IDR",
            rating: parsed.rating ?? null,
            ratingCount: parsed.ratingCount ?? null,
            soldCount: parsed.soldCount ?? null,
            url: page.url(),
            images: parsed.images ?? [],
            description: parsed.description ?? null,
            category: parsed.category ?? null,
            seller: parsed.seller ?? null,
            reviews: parsed.reviews ?? [],
            metadata: parsed.metadata ?? null,
            live: parsed.live ?? null,
            raw: parsed.metadata ?? payload
        };

        return result;
    } finally {
        try { await page.close(); } catch { }
        if (options?.useIncognito && context && typeof (context as any).close === "function") {
            try { await (context as any).close(); } catch { }
        }
    }
}
