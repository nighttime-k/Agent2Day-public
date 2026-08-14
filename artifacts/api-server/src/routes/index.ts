import { Router, type IRouter } from "express";
import healthRouter from "./health";
import articlesRouter from "./articles";
import categoriesRouter from "./categories";
import affiliatesRouter from "./affiliates";
import adsRouter from "./ads";
import adminAnalyticsRouter from "./admin-analytics";
import exportsRouter from "./exports";
import ingestWebhookRouter from "./ingest-webhook";
import rssFetcherRouter from "./rss-fetcher";
import playgroundRouter from "./playground";

const router: IRouter = Router();

router.use(healthRouter);
router.use(articlesRouter);
router.use(categoriesRouter);
router.use(affiliatesRouter);
router.use(adsRouter);
router.use(adminAnalyticsRouter);
router.use(exportsRouter);
router.use("/ingest/webhook", ingestWebhookRouter);
router.use(rssFetcherRouter);
router.use(playgroundRouter);

export default router;
