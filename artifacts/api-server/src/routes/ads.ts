import { Router, type IRouter } from "express";
import { collection, db, deleteDoc, doc, getDoc, getDocs, increment, orderBy, query, setDoc, updateDoc } from "@workspace/db";
import { CreateAdBody, UpdateAdParams, UpdateAdBody, DeleteAdParams } from "@workspace/api-zod";
import { requireAdmin, isAdminRequest } from "../lib/admin-auth";
import { createRateLimit } from "../lib/rate-limit";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// Rate limiters for public-facing endpoints
const adsListRateLimit = createRateLimit({ windowMs: 60_000, maxRequests: 120, keyPrefix: "ads-list" });
const adsTrackingRateLimit = createRateLimit({ windowMs: 60_000, maxRequests: 60, keyPrefix: "ads-track" });

router.get("/ads", adsListRateLimit, async (req, res): Promise<void> => {
  try {
    const snap = await getDocs(query(collection(db, "ad_slots"), orderBy("createdAt")));
    const allAds = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    // Admin sees everything (including inactive ads); public only sees active
    const isAdmin = await isAdminRequest(req);
    const ads = isAdmin ? allAds : allAds.filter((ad: any) => ad.isActive !== false);

    res.json(ads);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch ads" });
  }
});

router.post("/ads", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateAdBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const docRef = doc(collection(db, "ad_slots"));
    const ad = {
      id: docRef.id,
      name: parsed.data.name,
      provider: parsed.data.provider,
      placement: parsed.data.placement,
      adType: parsed.data.adType ?? "banner",
      priority: parsed.data.priority ?? 0,
      adCode: parsed.data.adCode ?? "",
      isActive: true,
      clickCount: 0,
      impressionCount: 0,
      createdAt: new Date().toISOString(),
    };

    await setDoc(docRef, ad);
    res.status(201).json(ad);
  } catch (err) {
    res.status(500).json({ error: "Failed to create ad slot" });
  }
});

router.patch("/ads/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = UpdateAdParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = UpdateAdBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {};
  if (body.data.name !== undefined) updateData.name = body.data.name;
  if (body.data.provider !== undefined) updateData.provider = body.data.provider;
  if (body.data.placement !== undefined) updateData.placement = body.data.placement;
  if (body.data.adType !== undefined) updateData.adType = body.data.adType;
  if (body.data.priority !== undefined) updateData.priority = body.data.priority;
  if (body.data.adCode !== undefined) updateData.adCode = body.data.adCode;
  if (body.data.isActive !== undefined) updateData.isActive = body.data.isActive;

  try {
    const docRef = doc(db, "ad_slots", String(params.data.id));
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      res.status(404).json({ error: "Ad slot not found" });
      return;
    }

    await updateDoc(docRef, updateData);
    res.json({ id: docRef.id, ...snap.data(), ...updateData });
  } catch (err) {
    res.status(500).json({ error: "Failed to update ad slot" });
  }
});

router.delete("/ads/:id", requireAdmin, async (req, res): Promise<void> => {
  const params = DeleteAdParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    const docRef = doc(db, "ad_slots", String(params.data.id));
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      res.status(404).json({ error: "Ad slot not found" });
      return;
    }

    await deleteDoc(docRef);
    res.sendStatus(204);
  } catch (err) {
    res.status(500).json({ error: "Failed to delete ad slot" });
  }
});

router.post("/ads/:id/impression", adsTrackingRateLimit, async (req, res): Promise<void> => {
  try {
    const docRef = doc(db, "ad_slots", String(req.params.id));
    await updateDoc(docRef, { impressionCount: increment(1) });
    res.sendStatus(204);
  } catch (err) {
    logger.warn({ err, adId: req.params.id }, "Ad impression tracking failed");
    res.sendStatus(204); // silently succeed — tracking is best-effort
  }
});

router.post("/ads/:id/click", adsTrackingRateLimit, async (req, res): Promise<void> => {
  try {
    const docRef = doc(db, "ad_slots", String(req.params.id));
    await updateDoc(docRef, { clickCount: increment(1) });
    res.sendStatus(204);
  } catch (err) {
    logger.warn({ err, adId: req.params.id }, "Ad click tracking failed");
    res.sendStatus(204);
  }
});

export default router;
