import { Router, type IRouter } from "express";
import { collection, db, deleteDoc, doc, getDoc, getDocs, orderBy, query, setDoc, updateDoc } from "@workspace/db";
import { CreateAffiliateBody, UpdateAffiliateParams, UpdateAffiliateBody, DeleteAffiliateParams, ClickAffiliateParams } from "@workspace/api-zod";
import { requireAdmin } from "../lib/admin-auth";

const router: IRouter = Router();

router.get("/affiliates", async (_req, res): Promise<void> => {
  try {
    const snap = await getDocs(query(collection(db, "affiliate_items"), orderBy("createdAt")));
    const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch affiliate items" });
  }
});

router.post("/affiliates", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateAffiliateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const docRef = doc(collection(db, "affiliate_items"));
    const item = {
      id: docRef.id,
      name: parsed.data.name,
      url: parsed.data.url,
      logoUrl: parsed.data.logoUrl ?? "",
      description: parsed.data.description ?? "",
      keywords: parsed.data.keywords ?? [],
      commission: parsed.data.commission ?? "",
      isActive: true,
      clickCount: 0,
      createdAt: new Date().toISOString(),
    };

    await setDoc(docRef, item);
    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ error: "Failed to create affiliate item" });
  }
});

router.patch("/affiliates/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = UpdateAffiliateParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = UpdateAffiliateBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (body.data.name !== undefined) updateData.name = body.data.name;
  if (body.data.url !== undefined) updateData.url = body.data.url;
  if (body.data.logoUrl !== undefined) updateData.logoUrl = body.data.logoUrl;
  if (body.data.description !== undefined) updateData.description = body.data.description;
  if (body.data.keywords !== undefined) updateData.keywords = body.data.keywords;
  if (body.data.commission !== undefined) updateData.commission = body.data.commission;
  if (body.data.isActive !== undefined) updateData.isActive = body.data.isActive;

  try {
    const docRef = doc(db, "affiliate_items", String(params.data.id));
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      res.status(404).json({ error: "Affiliate item not found" });
      return;
    }

    await updateDoc(docRef, updateData);
    res.json({ id: docRef.id, ...snap.data(), ...updateData });
  } catch (err) {
    res.status(500).json({ error: "Failed to update affiliate item" });
  }
});

router.delete("/affiliates/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = DeleteAffiliateParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    const docRef = doc(db, "affiliate_items", String(params.data.id));
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      res.status(404).json({ error: "Affiliate item not found" });
      return;
    }

    await deleteDoc(docRef);
    res.sendStatus(204);
  } catch (err) {
    res.status(500).json({ error: "Failed to delete affiliate item" });
  }
});

// Track a click and return 204 (called from frontend before opening link in new tab)
router.post("/affiliates/:id/click", async (req, res): Promise<void> => {
  const params = ClickAffiliateParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    const docRef = doc(db, "affiliate_items", String(params.data.id));
    const snap = await getDoc(docRef);
    if (!snap.exists()) { res.sendStatus(204); return; }
    await updateDoc(docRef, { clickCount: (snap.data().clickCount ?? 0) + 1 });
    res.sendStatus(204);
  } catch {
    res.sendStatus(204); // best-effort
  }
});

// Server-side masked redirect: GET /api/affiliates/:id/redirect → 302 to affiliate URL
router.get("/affiliates/:id/redirect", async (req, res): Promise<void> => {
  const params = ClickAffiliateParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    const docRef = doc(db, "affiliate_items", String(params.data.id));
    const snap = await getDoc(docRef);
    if (!snap.exists() || !snap.data().isActive) {
      res.status(404).send("Affiliate link not found");
      return;
    }

    const data = snap.data();
    // Increment click count best-effort (don't await to keep redirect fast)
    updateDoc(docRef, { clickCount: (data.clickCount ?? 0) + 1 }).catch(() => { /* ignore */ });

    const targetUrl = String(data.url);
    // Safety: only allow http/https redirects
    if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
      res.status(400).send("Invalid affiliate URL");
      return;
    }

    res.redirect(302, targetUrl);
  } catch {
    res.status(500).send("Redirect failed");
  }
});

export default router;
