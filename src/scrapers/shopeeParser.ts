// src/scrapers/shopeeParser.ts
import type { ScrapeResult, Review, Seller, LiveSession } from "./types";

/**
 * Helpers to try multiple strategies to extract product data from Shopee pages.
 *
 * Shopee often includes server-rendered JSON in window.__INITIAL_STATE__ or similar global vars.
 * Fallback to DOM selectors when the structured data isn't present.
 */

function safeNumber(v: unknown): number | null {
    if (v === null || v === undefined) return null;
    const n = Number(String(v).replace(/[^\d.-]/g, ""));
    return Number.isFinite(n) ? n : null;
}

export async function extractFromPageContext(page: puppeteer.Page): Promise<Partial<ScrapeResult>> {
    // run in page context — safe attempts: look for common global variables, JSON-LD, or structured script tags
    const payload = await page.evaluate(() => {
        // try known keys
        // 1) Shopee often embeds redux data under window.__SHOPEE_REDUX__
        // 2) Other variants: window.__INITIAL_STATE__, window.__DATA__, window.__SSR_STATE__
        const keys = ["__SHOPEE_REDUX__", "__INITIAL_STATE__", "__DATA__", "__SSR_STATE__", "__PRELOADED_STATE__"];
        const out: any = {};
        for (const k of keys) {
            try {
                const v = (window as any)[k];
                if (v) out[k] = v;
            } catch { /* ignore */ }
        }

        // 3) Look for JSON-LD scripts
        const ld = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(s => s.textContent);
        out.__JSON_LD__ = ld;

        // 4) Minimal DOM grabs
        const title = document.querySelector('meta[property="og:title"]')?.getAttribute("content") || document.querySelector("title")?.textContent || "";
        const url = location.href;
        const imageTags = Array.from(document.querySelectorAll('img')).slice(0, 30).map(i => (i.getAttribute("src") || i.getAttribute("data-src") || "").trim()).filter(Boolean);
        out.__meta__ = { title, url, imageTags };
        return out;
    });

    return payload;
}

/**
 * Normalize and parse the payload returned by extractFromPageContext
 * This function attempts to find product keys in nested JSON structures.
 */
export function parsePayloadToResult(payload: any, pageUrl: string): Partial<ScrapeResult> {
    // helper small searcher for nested keys
    function deepFind(obj: any, matchKey: string): any[] {
        const result: any[] = [];
        const seen = new WeakSet();
        function walk(x: any) {
            if (!x || typeof x !== "object" || seen.has(x)) return;
            seen.add(x);
            if (Array.isArray(x)) {
                for (const item of x) walk(item);
                return;
            }
            for (const k of Object.keys(x)) {
                try {
                    if (k.toLowerCase().includes(matchKey)) result.push(x[k]);
                } catch { }
                walk(x[k]);
            }
        }
        walk(obj);
        return result;
    }

    const out: Partial<ScrapeResult> = {
        platform: "shopee",
        url: pageUrl,
        images: [],
        metadata: payload
    };

    // 1) try find product object
    const productCandidates = [
        ...deepFind(payload, "item"), // look for keys with "item"
        ...deepFind(payload, "product"),
        ...deepFind(payload, "item_basic"),
        ...deepFind(payload, "shop"),
    ];

    // Flatten and attempt heuristics
    for (const candidate of productCandidates) {
        try {
            if (!candidate || typeof candidate !== "object") continue;
            // heuristics: must have name/title or itemid/productid
            const name = candidate.name || candidate.title || candidate.item_name || candidate.item_basic?.name || candidate.item_basic?.item_name;
            const pid = candidate.itemid || candidate.item_id || candidate.item_basic?.itemid || candidate.item_basic?.item_id || candidate.product_id || candidate.id;
            if (name && pid) {
                out.title = String(name).trim();
                out.externalId = `shopee:${String(pid)}`;
                out.price = safeNumber(candidate.price || candidate.item_basic?.price || candidate.price_before_discount || candidate.price_min);
                out.currency = candidate.currency || "IDR";
                out.rating = safeNumber(candidate.rating || candidate.average_rating || candidate.item_basic?.rating_star);
                out.ratingCount = safeNumber(candidate.rating_count || candidate.item_basic?.cmt_count || candidate.item_basic?.historical_sold);
                out.soldCount = safeNumber(candidate.sold || candidate.item_basic?.sold || candidate.item_basic?.historical_sold);
                // images
                const imgs = candidate.images || candidate.item_basic?.images || candidate.image || candidate.images_gallery || [];
                out.images = Array.isArray(imgs) ? imgs.map(String) : [String(imgs)].filter(Boolean);
                // description if available
                out.description = candidate.description || candidate.item_basic?.description || null;
                // seller
                const shop = candidate.shop || candidate.shop_info || candidate.item_basic?.shopid || candidate.shopid;
                if (shop) {
                    out.seller = typeof shop === "object" ? {
                        id: shop.shopid || shop.shop_id || shop.id,
                        name: shop.shopname || shop.name,
                        rating: safeNumber(shop.shop_rating || shop.rating),
                        followerCount: safeNumber(shop.fan_count || shop.follower_count),
                        url: shop.shop_url || null
                    } : { id: String(shop) };
                }
                break; // prefer first valid candidate
            }
        } catch (e) {
            // ignore and continue
        }
    }

    // 2) fallback: parse JSON-LD if not found
    if (!out.title && Array.isArray(payload.__JSON_LD__)) {
        for (const raw of payload.__JSON_LD__) {
            try {
                if (!raw) continue;
                const parsed = JSON.parse(raw);
                if (parsed && (parsed.name || parsed["@type"] === "Product")) {
                    out.title = parsed.name || parsed.title;
                    out.description = out.description ?? parsed.description ?? null;
                    out.images = out.images?.length ? out.images : (Array.isArray(parsed.image) ? parsed.image : (parsed.image ? [parsed.image] : []));
                    out.price = out.price ?? safeNumber(parsed.offers?.price || parsed.price);
                    out.currency = (out.currency ?? parsed.offers?.priceCurrency) || null;
                    if (parsed.sku || parsed.productID) out.externalId = out.externalId ?? `shopee:${parsed.sku || parsed.productID}`;
                    break;
                }
            } catch { /* ignore parse error */ }
        }
    }

    // 3) final fallback: DOM meta
    if ((!out.title || !out.externalId) && payload.__meta__) {
        out.title = out.title ?? payload.__meta__.title ?? null;
        if (!out.externalId) {
            try {
                const u = new URL(payload.__meta__.url);
                out.externalId = `shopee:${u.pathname}`;
            } catch { out.externalId = out.externalId ?? `shopee:unknown`; }
        }
        out.images = out.images?.length ? out.images : (payload.__meta__.imageTags ?? []);
    }

    // Ensure images array
    out.images = out.images ?? [];

    // 4) reviews — try to locate reviews array in payload
    const revCandidates = [...deepFind(payload, "comment"), ...deepFind(payload, "rating"), ...deepFind(payload, "reviews"), ...deepFind(payload, "feedback")];
    const reviews: Review[] = [];
    for (const rc of revCandidates) {
        if (!Array.isArray(rc)) continue;
        for (const r of rc.slice(0, 50)) {
            if (!r) continue;
            const content = r.comment || r.content || r.review || r.text;
            const rating = safeNumber(r.rating || r.star || r.rating_score || r.rating_value) ?? 0;
            if (content) reviews.push({ id: r.id || undefined, author: r.author || r.username || r.user || null, rating: rating, content: String(content), createdAt: r.created_at || r.time || null });
        }
        if (reviews.length) break;
    }
    if (reviews.length) out.reviews = reviews;

    // 5) live session detection (naive): try find live keys or meta indicating live viewer count
    const liveCandidates = [...deepFind(payload, "live"), ...deepFind(payload, "viewer"), ...deepFind(payload, "live_session")];
    for (const lc of liveCandidates) {
        if (!lc) continue;
        if (typeof lc === "object" && (lc.viewer_count || lc.viewers || lc.live)) {
            out.live = {
                isLive: Boolean(lc.is_live ?? true),
                viewers: safeNumber(lc.viewer_count || lc.views || lc.viewers) ?? null,
                startedAt: lc.started_at ?? null,
                sessionUrl: lc.session_url ?? null,
                platform: "shopee_live"
            } as LiveSession;
            break;
        }
    }

    return out;
}

export function extractShopAndItemIdFromUrl(url: string) {
    const match = url.match(/i\.(\d+)\.(\d+)/);
    if (match) {
        return { shopId: match[1], itemId: match[2] };
    }
    return null;
}
