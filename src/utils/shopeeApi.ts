// src/utils/shopeeApi.ts
import fs from "fs";
import path from "path";

export async function getShopeeItemByApi(itemId: number, shopId: number, cookiesPath = "cookies/shopee.json") {
    // load cookies file and build Cookie header
    const cookieFile = path.isAbsolute(cookiesPath) ? cookiesPath : path.join(process.cwd(), cookiesPath);
    let cookieHeader = "";
    try {
        const raw = fs.readFileSync(cookieFile, "utf-8");
        const cookies = JSON.parse(raw) as Array<any>;
        cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
    } catch (err) {
        console.warn("⚠️ Unable to read cookies for API call:", err);
    }

    const url = `https://shopee.co.id/api/v4/item/get?itemid=${itemId}&shopid=${shopId}`;
    const res = await fetch(url, {
        headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
            Cookie: cookieHeader,
            Referer: `https://shopee.co.id/product/${shopId}/${itemId}`,
            "x-api-source": "pc",
        },
    });

    try {
        const json = await res.json();
        return json;
    } catch (err) {
        throw new Error("Invalid JSON response from Shopee API: " + String(err));
    }
}
