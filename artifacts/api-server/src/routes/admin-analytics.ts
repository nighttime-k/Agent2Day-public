import { Router, type IRouter } from "express";
import { collection, db, doc, getDoc, getDocs, setDoc } from "@workspace/db";
import { CreateReadingMetricBody } from "@workspace/api-zod";
import { requireAdmin } from "../lib/admin-auth";
import { createRateLimit } from "../lib/rate-limit";

const router: IRouter = Router();

const readingMetricRateLimit = createRateLimit({
  windowMs: 15 * 60 * 1000,
  maxRequests: 60,
  keyPrefix: "analytics-read",
});

// 1. Fetch AI Model Config
router.get("/settings/ai", requireAdmin, async (_req, res): Promise<void> => {
  try {
    const docRef = doc(db, "settings", "ai_config");
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      res.json({
        summarizerProvider: "google",
        summarizerModel: "gemini-3.5-flash",
        imageProvider: "google",
        imageModel: "imagen-4.0-generate-001",
        ttsProvider: "google",
        ttsModel: "gemini-3.1-flash-tts-preview"
      });
      return;
    }
    res.json(snap.data());
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch AI settings" });
  }
});

// 2. Save AI Model Config
router.post("/settings/ai", requireAdmin, async (req, res): Promise<void> => {
  try {
    const docRef = doc(db, "settings", "ai_config");
    await setDoc(docRef, {
      summarizerProvider: req.body.summarizerProvider ?? "google",
      summarizerModel: req.body.summarizerModel ?? "gemini-3.5-flash",
      imageProvider: req.body.imageProvider ?? "google",
      imageModel: req.body.imageModel ?? "imagen-4.0-generate-001",
      ttsProvider: req.body.ttsProvider ?? "google",
      ttsModel: req.body.ttsModel ?? "gemini-3.1-flash-tts-preview"
    });
    res.json({ success: true, message: "AI Settings saved" });
  } catch (err) {
    res.status(500).json({ error: "Failed to save AI settings" });
  }
});

// 3. Post Reading Duration Session
router.post("/analytics/read", readingMetricRateLimit, async (req, res): Promise<void> => {
  const parsed = CreateReadingMetricBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { articleId, articleTitle, duration } = parsed.data;

  try {
    const docRef = doc(collection(db, "article_durations"));
    await setDoc(docRef, {
      id: docRef.id,
      articleId,
      articleTitle: articleTitle || "บทความทั่วไป",
      duration,
      timestamp: new Date().toISOString()
    });
    res.status(201).json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to save viewing metric" });
  }
});

// 4. Retrieve viewing average statistics
router.get("/analytics/viewtime", requireAdmin, async (_req, res): Promise<void> => {
  try {
    const baseSnap = await getDocs(collection(db, "article_durations"));
    const durations = baseSnap.docs.map(doc => doc.data() as any);

    const aggregated: Record<string, { articleId: string; articleTitle: string; totalDur: number; count: number }> = {};
    durations.forEach(d => {
      const key = d.articleId;
      if (!aggregated[key]) {
        aggregated[key] = { articleId: d.articleId, articleTitle: d.articleTitle || "ข่าวสาร", totalDur: 0, count: 0 };
      }
      aggregated[key].totalDur += d.duration || 0;
      aggregated[key].count += 1;
    });

    const results = Object.values(aggregated).map(item => ({
      articleId: item.articleId,
      title: item.articleTitle,
      totalDuration: item.totalDur,
      sessionCount: item.count,
      averageDuration: Math.round(item.totalDur / item.count)
    })).sort((a,b) => b.averageDuration - a.averageDuration);

    res.json(results);
  } catch (err) {
    res.status(500).json({ error: "Failed to construct viewtime statistics" });
  }
});

// 5. Get aggregated and categorized Token Usage for charts
router.get("/tokens/usage", requireAdmin, async (_req, res): Promise<void> => {
  try {
    const usageSnap = await getDocs(collection(db, "token_usage"));
    const logs = usageSnap.docs.map(doc => ({ id: doc.id, ...doc.data() as any }));

    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalTokens = 0;

    const summaryByFeature: Record<string, number> = {
      summarization: 0,
      image_generation: 0,
      tts: 0
    };

    const dailyBreakdown: Record<string, { summarization: number; image_generation: number; tts: number; total: number }> = {};

    logs.forEach(log => {
      const dateStr = log.timestamp ? log.timestamp.split("T")[0] : new Date().toISOString().split("T")[0];
      const feat = log.feature || "summarization";
      const total = log.totalTokens || (log.inputTokens + log.outputTokens) || 0;

      totalInputTokens += log.inputTokens || 0;
      totalOutputTokens += log.outputTokens || 0;
      totalTokens += total;

      if (summaryByFeature[feat] !== undefined) {
        summaryByFeature[feat] += total;
      } else {
        summaryByFeature[feat] = total;
      }

      if (!dailyBreakdown[dateStr]) {
        dailyBreakdown[dateStr] = { summarization: 0, image_generation: 0, tts: 0, total: 0 };
      }
      if (dailyBreakdown[dateStr][feat] !== undefined) {
        dailyBreakdown[dateStr][feat] += total;
      }
      dailyBreakdown[dateStr].total += total;
    });

    res.json({
      summary: {
        totalInputTokens,
        totalOutputTokens,
        totalTokens,
        byFeature: summaryByFeature
      },
      daily: Object.entries(dailyBreakdown).map(([date, data]) => ({
        date,
        ...data
      })).sort((a,b) => a.date.localeCompare(b.date))
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to construct token database summary" });
  }
});

export default router;
