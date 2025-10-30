// src/scrapers/puppeteerPool.ts
import puppeteer, { Browser, type LaunchOptions } from "puppeteer";
import { CHROMIUM_PATH, NODE_ENV } from "../config/env";

let _browser: Browser | null = null;

export async function getBrowser(options?: { useChromiumPath?: boolean; headless?: boolean; extraArgs?: string[] }): Promise<Browser> {
    if (_browser) return _browser;
    const launchOptions: LaunchOptions = {
        headless: options?.headless ?? true,
        args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            ...(options?.extraArgs ?? [])
        ]
    };

    // explicit executablePath only if provided by env (useful for container)
    if (CHROMIUM_PATH) (launchOptions as any).executablePath = CHROMIUM_PATH;

    // In CI/dev, keep default. Puppeteer will download bundled Chromium on install.
    _browser = await puppeteer.launch(launchOptions);
    // graceful close in dev/prod when process ends
    if (NODE_ENV !== "test") {
        const cleanup = async () => {
            try { await _browser?.close(); } catch (e) { /* ignore */ }
        };
        process.on("exit", cleanup);
        process.on("SIGINT", async () => { await cleanup(); process.exit(0); });
        process.on("SIGTERM", async () => { await cleanup(); process.exit(0); });
    }
    return _browser;
}

export async function closeBrowser() {
    try {
        await _browser?.close();
    } finally {
        _browser = null;
    }
}
