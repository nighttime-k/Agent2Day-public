import { Router, type IRouter } from "express";
import { collection, db, doc, getDocs, limit, orderBy, query, setDoc, where } from "@workspace/db";
import { CreateCategoryBody } from "@workspace/api-zod";
import { requireAdmin } from "../lib/admin-auth";
import { categoryNameFromSlug, normalizeCategorySlug } from "../lib/category-normalization";

const router: IRouter = Router();

router.get("/categories", async (_req, res): Promise<void> => {
  try {
    const catSnap = await getDocs(query(collection(db, "categories"), orderBy("name")));
    const categoriesList = catSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    const artSnap = await getDocs(collection(db, "articles"));
    const articlesList = artSnap.docs.map(doc => doc.data());

    const categories = categoriesList.map((cat: any) => {
      const articleCount = articlesList.filter((art: any) => art.categoryId === cat.id).length;
      return {
        ...cat,
        articleCount
      };
    });

    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch categories" });
  }
});

router.post("/categories", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateCategoryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const slug = normalizeCategorySlug(parsed.data.slugSet ?? parsed.data.slug ?? parsed.data.name);
    const existingSnap = await getDocs(query(collection(db, "categories"), where("slug", "==", slug), limit(1)));
    if (!existingSnap.empty) {
      const existing = { id: existingSnap.docs[0].id, ...existingSnap.docs[0].data() };
      res.status(200).json({ ...existing, articleCount: 0 });
      return;
    }

    const docRef = doc(collection(db, "categories"));
    const category = {
      id: docRef.id,
      name: parsed.data.name.trim() || categoryNameFromSlug(slug),
      slug,
      description: parsed.data.description ?? "",
      createdAt: new Date().toISOString(),
    };

    await setDoc(docRef, category);
    res.status(201).json({ ...category, articleCount: 0 });
  } catch (err) {
    res.status(500).json({ error: "Failed to create category" });
  }
});

export default router;
