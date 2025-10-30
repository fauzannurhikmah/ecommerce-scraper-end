// src/routes/product.ts
import { Elysia, t } from "elysia";
import prisma from "../services/prisma.service";

const router = new Elysia();

router.get("/products/:id", async ({ params }) => {
    const id = String(params.id);
    const product = await prisma.product.findUnique({ where: { id }, include: { snapshots: true, reviews: true } });
    if (!product) return { ok: false, message: "not found" };
    return { ok: true, product };
}, { params: t.Object({ id: t.String() }) });

export default router;
