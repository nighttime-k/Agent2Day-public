import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { BookOpen, ExternalLink, FileText, ImageIcon, Loader2, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useEditorialWorkspace } from "./EditorialWorkspaceContext";

interface ArticleRow {
  id: string;
  title: string;
  status: string;
  categoryName?: string | null;
  publishedAt?: string;
  sourceUrl?: string;
  imageUrl?: string | null;
  slug?: string;
  contentType?: "news" | "deep_dive";
}

interface ArticleDetail extends ArticleRow {
  summary?: string;
  content?: string;
  imageUrl?: string | null;
  audioUrl?: string | null;
  sourceTitle?: string;
  categorySlug?: string | null;
  tags?: Array<{ name?: string; slug?: string }>;
  authorName?: string;
  seoTitle?: string | null;
  metaDescription?: string | null;
  contentFormat?: "plain" | "markdown";
  longFormDraft?: {
    title?: string;
    summary?: string;
    content?: string;
    categorySlug?: string;
    imageUrl?: string | null;
    audioUrl?: string | null;
    sourceTitle?: string;
    sourceUrl?: string | null;
    tags?: Array<{ name?: string; slug?: string }>;
    authorName?: string;
    seoTitle?: string;
    metaDescription?: string;
    contentFormat?: "plain" | "markdown";
  } | null;
}

interface NewsManagementProps {
  authenticatedFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

function formatDate(value?: string) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function NewsManagement({ authenticatedFetch }: NewsManagementProps) {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { setDraftArticle } = useEditorialWorkspace();
  const [articles, setArticles] = useState<ArticleRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [convertingArticleId, setConvertingArticleId] = useState<string | null>(null);
  const [deletingArticleId, setDeletingArticleId] = useState<string | null>(null);

  const loadArticles = async () => {
    setIsLoading(true);
    try {
      const res = await authenticatedFetch("/api/articles?limit=100");
      if (!res.ok) throw new Error("โหลดรายการข่าวไม่สำเร็จ");
      const data = await res.json();
      setArticles(data.articles ?? []);
    } catch (err) {
      toast({
        title: "โหลดข่าวไม่สำเร็จ",
        description: err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadArticles();
  }, []);

  const handleEdit = async (article: ArticleRow) => {
    setEditingArticleId(article.id);
    try {
      const res = await authenticatedFetch(`/api/articles/${article.id}`);
      const data = await res.json().catch(() => null) as ArticleDetail | null;
      if (!res.ok || !data) throw new Error(data && "error" in data ? String((data as { error?: unknown }).error) : "โหลดข่าวไม่สำเร็จ");
      const savedDraft = data.contentType === "deep_dive" ? data.longFormDraft ?? null : null;

      setDraftArticle({
        articleId: data.id,
        articleSlug: data.slug,
        articleStatus: data.status === "draft" ? "draft" : "published",
        publishedAt: data.publishedAt ?? null,
        editingMode: data.contentType === "deep_dive" ? "deep_dive" : "news",
        sourceTitle: savedDraft?.sourceTitle ?? data.sourceTitle ?? data.title,
        sourceUrl: savedDraft?.sourceUrl ?? data.sourceUrl ?? "",
        thaiTitle: savedDraft?.title ?? data.title,
        thaiSummary: savedDraft?.summary ?? data.summary ?? "",
        thaiContent: savedDraft?.content ?? data.content ?? "",
        tags: (savedDraft?.tags ?? data.tags ?? []).map((tag) => tag.name ?? tag.slug ?? "").filter(Boolean),
        categorySlug: savedDraft?.categorySlug ?? data.categorySlug ?? "ai-news",
        imageUrl: savedDraft?.imageUrl ?? data.imageUrl ?? null,
        audioUrl: savedDraft?.audioUrl ?? data.audioUrl ?? null,
        authorName: savedDraft?.authorName ?? data.authorName ?? "Agent2Day Editorial Team",
        seoTitle: savedDraft?.seoTitle ?? data.seoTitle ?? "",
        metaDescription: savedDraft?.metaDescription ?? data.metaDescription ?? "",
        contentType: data.contentType === "deep_dive" ? "deep_dive" : "news",
        contentFormat: savedDraft?.contentFormat ?? data.contentFormat ?? (data.contentType === "deep_dive" ? "markdown" : "plain"),
        createdAt: new Date().toISOString(),
      });
      setLocation("/admin/draft");
    } catch (err) {
      toast({
        title: "เปิด Draft ไม่สำเร็จ",
        description: err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง",
        variant: "destructive",
      });
    } finally {
      setEditingArticleId(null);
    }
  };

  const handleConvertToOriginal = async (article: ArticleRow) => {
    setConvertingArticleId(article.id);
    try {
      const res = await authenticatedFetch(`/api/articles/${article.id}`);
      const data = await res.json().catch(() => null) as ArticleDetail | null;
      if (!res.ok || !data) throw new Error("โหลดข่าวต้นฉบับไม่สำเร็จ");

      const savedDraft = data.longFormDraft ?? null;
      setDraftArticle({
        articleId: data.id,
        articleSlug: data.slug,
        articleStatus: data.status === "draft" ? "draft" : "published",
        publishedAt: data.publishedAt ?? null,
        editingMode: "convert_to_deep_dive",
        sourceTitle: savedDraft?.sourceTitle ?? data.sourceTitle ?? data.title,
        sourceUrl: savedDraft?.sourceUrl ?? data.sourceUrl ?? "",
        thaiTitle: savedDraft?.title ?? data.title,
        thaiSummary: savedDraft?.summary ?? data.summary ?? "",
        thaiContent: savedDraft?.content ?? data.content ?? "",
        tags: (savedDraft?.tags ?? data.tags ?? []).map((tag) => tag.name ?? tag.slug ?? "").filter(Boolean),
        categorySlug: savedDraft?.categorySlug ?? data.categorySlug ?? "ai-news",
        imageUrl: savedDraft?.imageUrl ?? data.imageUrl ?? null,
        audioUrl: savedDraft?.audioUrl ?? data.audioUrl ?? null,
        authorName: savedDraft?.authorName ?? data.authorName ?? "Agent2Day Editorial Team",
        seoTitle: savedDraft?.seoTitle ?? data.seoTitle ?? "",
        metaDescription: savedDraft?.metaDescription ?? data.metaDescription ?? "",
        contentType: "deep_dive",
        contentFormat: savedDraft?.contentFormat ?? "markdown",
        createdAt: new Date().toISOString(),
      });
      setLocation("/admin/draft");
    } catch (err) {
      toast({
        title: "เปิดร่าง Original ไม่สำเร็จ",
        description: err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง",
        variant: "destructive",
      });
    } finally {
      setConvertingArticleId(null);
    }
  };

  const handleDelete = async (article: ArticleRow) => {
    const confirmed = window.confirm(`ลบข่าวนี้ออกจากเว็บไซต์?\n\n${article.title}`);
    if (!confirmed) return;

    setDeletingArticleId(article.id);
    try {
      const res = await authenticatedFetch(`/api/articles/${article.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "ลบข่าวไม่สำเร็จ");
      }

      setArticles((current) => current.filter((item) => item.id !== article.id));
      toast({
        title: "ลบข่าวแล้ว",
        description: article.title,
      });
    } catch (err) {
      toast({
        title: "ลบข่าวไม่สำเร็จ",
        description: err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง",
        variant: "destructive",
      });
    } finally {
      setDeletingArticleId(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2">
          <FileText className="h-4 w-4" />
          จัดการข่าวและ Original
        </CardTitle>
        <Button variant="outline" size="sm" onClick={loadArticles} disabled={isLoading}>
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Refresh"}
        </Button>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-md border">
          <Table className="min-w-[820px]">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[96px]">ภาพ</TableHead>
                <TableHead>หัวข้อ</TableHead>
                <TableHead className="w-[140px]">สถานะ</TableHead>
                <TableHead className="w-[190px]">เผยแพร่</TableHead>
                <TableHead className="w-[180px] text-right">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      กำลังโหลด
                    </span>
                  </TableCell>
                </TableRow>
              ) : articles.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                    ยังไม่มีข่าว
                  </TableCell>
                </TableRow>
              ) : (
                articles.map((article) => (
                  <TableRow key={article.id}>
                    <TableCell>
                      {article.imageUrl ? (
                        <img src={article.imageUrl} alt="" className="h-12 w-20 rounded-md object-cover" loading="lazy" />
                      ) : (
                        <div className="flex h-12 w-20 items-center justify-center rounded-md border border-dashed bg-stone-50 text-muted-foreground">
                          <ImageIcon className="h-4 w-4" />
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium leading-snug">{article.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{article.categoryName || "ไม่ระบุหมวด"}</span>
                        <Badge variant="outline" className={article.contentType === "deep_dive" ? "border-sky-200 bg-sky-50 text-sky-800" : ""}>
                          {article.contentType === "deep_dive" ? "Original" : "ข่าว"}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={article.status === "published" ? "default" : "outline"}>{article.status}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDate(article.publishedAt)}</TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex gap-2">
                        {article.sourceUrl ? (
                          <Button variant="outline" size="sm" asChild>
                            <a href={article.sourceUrl} target="_blank" rel="noreferrer" aria-label={`เปิดแหล่งข่าวของ ${article.title} ในแท็บใหม่`}>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        ) : null}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleEdit(article)}
                          disabled={editingArticleId === article.id}
                          aria-label={`แก้ไข ${article.title}`}
                        >
                          {editingArticleId === article.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Pencil className="h-3.5 w-3.5" />}
                        </Button>
                        {article.contentType !== "deep_dive" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleConvertToOriginal(article)}
                            disabled={convertingArticleId === article.id}
                            aria-label={`แปลง ${article.title} เป็นบทความยาว`}
                            title="เปิดเป็นร่าง Agent2Day Original"
                          >
                            {convertingArticleId === article.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookOpen className="h-3.5 w-3.5" />}
                          </Button>
                        ) : null}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDelete(article)}
                          disabled={deletingArticleId === article.id}
                          className="text-red-600 hover:text-red-700"
                          aria-label={`ลบ ${article.title}`}
                        >
                          {deletingArticleId === article.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
