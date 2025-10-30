import puppeteer from "puppeteer-core";
import path from "path";
import fs from "fs";
import { extractFromPageContext, parsePayloadToResult, extractShopAndItemIdFromUrl } from "../shopeeParser";
import type { ScrapeResult } from "../types";
import { executablePath } from "puppeteer";

async function runShopeeScrape(targetUrl: string) {
    const cookiesPath = path.resolve("cookies/shopee.json");

    // ✅ Check cookies exist
    if (!fs.existsSync(cookiesPath)) {
        console.error("❌ Cookie file not found:", cookiesPath);
        console.error("Run: bun run src/utils/saveCookies.ts first to login and save cookies.");
        process.exit(1);
    }

    console.log(`→ starting puppeteer scraper with cookies: ${cookiesPath}`);

    // ✅ Launch puppeteer
    const browser = await puppeteer.launch({
        headless: false,
        executablePath: executablePath(),
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const page = await browser.newPage();

    // ✅ Inject cookies
    const cookies = JSON.parse(fs.readFileSync(cookiesPath, "utf8"));
    await page.setCookie(...cookies);
    console.log(`✅ Injected ${cookies.length} cookies from ${cookiesPath}`);

    try {
        // Go to product page
        await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 60000 });

        const payloadS = await page.evaluate(() => window.__SHOPEE_REDUX__ || null);

        const currentUrl = page.url();
        if (currentUrl.includes("verify") || !payloadS) {
            console.warn("⚠️ Page may not contain full data. Trying Shopee API fallback...");

            const ids = extractShopAndItemIdFromUrl(targetUrl);
            if (!ids) {
                console.error("❌ Could not extract shopId/itemId from url for API fallback.");
                await browser.close();
                return;
            }

            console.log(`✅ Extracted shopId=${ids.shopId}, itemId=${ids.itemId}`);

            const apiUrl = `https://shopee.co.id/api/v4/item/get?itemid=${ids.itemId}&shopid=${ids.shopId}`;

            try {
                const res = await fetch(apiUrl, {
                    headers: {
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
                        "Referer": targetUrl,
                        "Accept": "application/json",
                    },
                });
                const json = await res.json();

                if (json && json.data) {
                    console.log("✅ API data fetched successfully.");
                    const data = json.data;
                    const result: ScrapeResult = {
                        platform: "shopee",
                        url: targetUrl,
                        externalId: `shopee:${data.itemid}`,
                        title: data.name,
                        description: data.description,
                        price: data.price / 100000, // Shopee price in cents
                        currency: "IDR",
                        rating: data.item_rating?.rating_star || null,
                        ratingCount: data.item_rating?.rating_count?.[0] || null,
                        soldCount: data.historical_sold || null,
                        images: data.images?.map((img: string) => `https://down-id.img.susercontent.com/file/${img}`) || [],
                        seller: {
                            id: data.shopid,
                            name: data.shop_name,
                            rating: data.shop_rating,
                            followerCount: data.shop_follow_count,
                            url: `https://shopee.co.id/shop/${data.shopid}`,
                        },
                        reviews: [],
                        metadata: { apiRaw: data },
                    };

                    console.log("✅ Final merged data:");
                    console.dir(result, { depth: 3 });
                    await browser.close();
                    return;
                } else {
                    console.warn("⚠️ API fallback returned empty data:", json);
                }
            } catch (err) {
                console.error("❌ API fallback failed:", err);
            }
        }


        // ✅ Extract data from page
        const payload = await extractFromPageContext(page);
        const result = parsePayloadToResult(payload, targetUrl) as ScrapeResult;

        console.log("✅ Parsed product data:");
        console.dir(result, { depth: 3 });
    } catch (err) {
        console.error("❌ Scrape failed:", err);
    } finally {
        await browser.close();
    }
}

// CLI entrypoint
const urlArg = process.argv[2];
if (!urlArg) {
    console.error("Usage: bun run src/scrapers/fixtures/sample-shopee-run.ts <shopee_product_url>");
    process.exit(1);
}

runShopeeScrape(urlArg);
