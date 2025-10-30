// src/routes/scrape.ts
import { Elysia, t } from "elysia";
import { enqueueScrape } from "../jobs/queue";

const router = new Elysia();

router.post("/scrape", async ({ body }) => {
    const { url, platform } = body as { url: string; platform: string };
    if (!url || !platform) return { ok: false, message: "url & platform required" };
    await enqueueScrape(url, platform);
    return { ok: true, message: "queued" };
}, {
    body: t.Object({ url: t.String(), platform: t.String() })
});

export default router;
