// src/services/scraper.service.ts
import puppeteer from "puppeteer-extra";
import { CHROMIUM_PATH } from "../config/env";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import AnonymizeUA from "puppeteer-extra-plugin-anonymize-ua";
import prisma from "./prisma.service";

puppeteer.use(StealthPlugin());
puppeteer.use(AnonymizeUA());

export async function launchBrowser() {
    return puppeteer.launch({
        headless: true,
        executablePath: CHROMIUM_PATH,
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-blink-features=AutomationControlled",]
    });
}

/**
 * Very small example: scrape a generic product page expecting certain selectors.
 * In production create one scraper per platform with dedicated selectors & JSON extraction.
 */
export async function scrapeProductPage(url: string, platform: string) {
    const browser = await launchBrowser();
    const page = await browser.newPage();
    try {
        await page.goto(url, { waitUntil: "networkidle2", timeout: 60000 });

        // naive extraction (example only)
        const data = await page.evaluate(() => {
            const title = document.querySelector("title")?.textContent ?? "";
            const priceText = document.querySelector("[class*=price]")?.textContent ?? "";
            return { title, priceText, url: location.href };
        });

        // normalize price (very naive)
        const price = Number(String(data.priceText).replace(/[^\d]/g, "")) || 0;

        // upsert product into DB (simplified)
        const externalId = `${platform}:${new URL(url).pathname}`;
        const product = await prisma.product.upsert({
            where: { externalId },
            create: { externalId, name: data.title || "unknown", price, url },
            update: { name: data.title || undefined, price, url }
        });

        // snapshot
        await prisma.productSnapshot.create({ data: { productId: product.id, price, soldCount: 0 } });

        return product;
    } finally {
        await browser.close();
    }
}
