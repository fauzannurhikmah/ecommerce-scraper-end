import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import fs from "fs";
import path from "path";
import readline from "readline";

// aktifkan stealth agar tidak terdeteksi bot
puppeteer.use(StealthPlugin());

export async function saveShopeeCookies(page: any) {
    await page.goto("https://shopee.co.id/buyer/login", {
        waitUntil: "networkidle2",
    });

    console.log("⚠️ Silakan login manual ke Shopee di browser yang terbuka.");
    console.log("👉 Setelah berhasil login, tekan [ENTER] di terminal ini untuk melanjutkan.");

    await new Promise<void>((resolve) => {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
        });
        rl.question("", () => {
            rl.close();
            resolve();
        });
    });

    const cookies = await page.cookies();
    const cookiesPath = path.join(process.cwd(), "cookies", "shopee.json");

    fs.mkdirSync(path.dirname(cookiesPath), { recursive: true });
    fs.writeFileSync(cookiesPath, JSON.stringify(cookies, null, 2));

    console.log("✅ Cookies Shopee berhasil disimpan ke:", cookiesPath);
}

if (import.meta.main) {
    (async () => {
        const browser = await puppeteer.launch({
            headless: false,
            executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
            defaultViewport: null,
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-blink-features=AutomationControlled",
            ],
        });

        const page = await browser.newPage();
        await saveShopeeCookies(page);

        await browser.close();
    })();
}
