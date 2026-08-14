import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import {
  Bold,
  BookOpen,
  ExternalLink,
  Eye,
  FileText,
  Heading2,
  Heading3,
  ImagePlus,
  Link2,
  List,
  Loader2,
  Music,
  PenLine,
  Quote,
  Radio,
  Save,
  SearchCheck,
  Send,
  Sparkles,
  SquarePen,
  UploadCloud,
  X,
} from "lucide-react";
import { MarkdownArticle } from "@/components/article/MarkdownArticle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useEditorialWorkspace, type DraftArticleState } from "./EditorialWorkspaceContext";

interface DraftCmsProps {
  authenticatedFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

type ContentType = "news" | "deep_dive";

interface GroundedProposal {
  markdown: string;
  sourceUrl: string;
  sourceCharacterCount: number;
  grounding: string;
  provider: string;
  modelName: string;
}

function tagsToInput(tags?: string[]) {
  return (tags ?? []).join(", ");
}

function inputToTags(value: string) {
  return value.split(",").map((tag) => tag.trim()).filter(Boolean);
}

function slugifyTag(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9ก-๙\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("อ่านไฟล์ไม่สำเร็จ"));
    reader.readAsDataURL(file);
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("แปลงรูปภาพไม่สำเร็จ")), type, quality);
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("อ่านรูปภาพไม่สำเร็จ"));
    };
    image.src = objectUrl;
  });
}

async function prepareImageDataUrl(file: File): Promise<string> {
  if (file.type === "image/svg+xml") return readFileAsDataUrl(file);
  const image = await loadImage(file);
  const maxDimension = 1600;
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) return readFileAsDataUrl(file);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await canvasToBlob(canvas, "image/jpeg", 0.86);
  return readFileAsDataUrl(new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }));
}

async function prepareUploadDataUrl(file: File, mediaType: "image" | "audio") {
  return mediaType === "image" ? prepareImageDataUrl(file) : readFileAsDataUrl(file);
}

function createBlankDraft(contentType: ContentType): DraftArticleState {
  return {
    editingMode: contentType === "deep_dive" ? "deep_dive" : "news",
    articleStatus: "draft",
    sourceTitle: "",
    sourceUrl: "",
    thaiTitle: "",
    thaiSummary: "",
    thaiContent: "",
    tags: ["AI", "Technology"],
    categorySlug: "ai-news",
    imageUrl: null,
    audioUrl: null,
    authorName: "Agent2Day Editorial Team",
    seoTitle: "",
    metaDescription: "",
    contentType,
    contentFormat: contentType === "deep_dive" ? "markdown" : "plain",
    createdAt: new Date().toISOString(),
  };
}

export default function DraftCms({ authenticatedFetch }: DraftCmsProps) {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { draftArticle, setDraftArticle, setSelectedArticle } = useEditorialWorkspace();
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [contentType, setContentType] = useState<ContentType>("news");
  const [tagsInput, setTagsInput] = useState("");
  const [categorySlug, setCategorySlug] = useState("ai-news");
  const [imageUrl, setImageUrl] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [authorName, setAuthorName] = useState("Agent2Day Editorial Team");
  const [seoTitle, setSeoTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [editorView, setEditorView] = useState<"write" | "preview">("write");
  const [isPublishing, setIsPublishing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingMediaType, setUploadingMediaType] = useState<"image" | "audio" | null>(null);
  const [imagePreviewError, setImagePreviewError] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [audioUploadError, setAudioUploadError] = useState<string | null>(null);
  const [showSourceFields, setShowSourceFields] = useState(false);
  const [aiProvider, setAiProvider] = useState("openrouter");
  const [aiModelName, setAiModelName] = useState("google/gemini-2.5-flash");
  const [isGeneratingLongForm, setIsGeneratingLongForm] = useState(false);
  const [groundedProposal, setGroundedProposal] = useState<GroundedProposal | null>(null);

  useEffect(() => {
    if (!draftArticle) return;
    setTitle(draftArticle.thaiTitle ?? "");
    setSummary(draftArticle.thaiSummary ?? "");
    setContent(draftArticle.thaiContent ?? "");
    setContentType(draftArticle.contentType === "deep_dive" ? "deep_dive" : "news");
    setTagsInput(tagsToInput(draftArticle.tags ?? ["AI", "Technology"]));
    setCategorySlug(draftArticle.categorySlug ?? "ai-news");
    setImageUrl(draftArticle.imageUrl ?? "");
    setAudioUrl(draftArticle.audioUrl ?? "");
    setSourceUrl(draftArticle.sourceUrl ?? "");
    setSourceTitle(draftArticle.sourceTitle ?? draftArticle.thaiTitle ?? "");
    setAuthorName(draftArticle.authorName ?? "Agent2Day Editorial Team");
    setSeoTitle(draftArticle.seoTitle ?? "");
    setMetaDescription(draftArticle.metaDescription ?? "");
    setImagePreviewError(false);
    setImageUploadError(null);
    setAudioUploadError(null);
    setShowSourceFields(Boolean(draftArticle.sourceUrl));
    setGroundedProposal(null);
    setEditorView("write");
  }, [draftArticle]);

  useEffect(() => setImagePreviewError(false), [imageUrl]);

  const tagObjects = useMemo(
    () => inputToTags(tagsInput)
      .map((tag) => ({ name: tag, slug: slugifyTag(tag) }))
      .filter((tag) => tag.slug),
    [tagsInput],
  );
  const isOriginal = contentType === "deep_dive";
  const isConversion = draftArticle?.editingMode === "convert_to_deep_dive";
  const canonicalPath = draftArticle?.articleSlug
    ? `/deep-dive/${draftArticle.articleSlug}`
    : "/deep-dive/[สร้างหลังบันทึกร่าง]";

  const updateDraftIdentity = (updates: Partial<DraftArticleState>) => {
    if (!draftArticle) return;
    setDraftArticle({ ...draftArticle, ...updates });
  };

  const handleUpload = async (file: File | undefined, mediaType: "image" | "audio") => {
    if (!file) return;
    if (!file.type.startsWith(`${mediaType}/`)) {
      toast({
        title: "ไฟล์ไม่ตรงประเภท",
        description: mediaType === "image" ? "กรุณาเลือกไฟล์รูปภาพ" : "กรุณาเลือกไฟล์เสียง",
        variant: "destructive",
      });
      return;
    }

    setUploadingMediaType(mediaType);
    if (mediaType === "image") setImageUploadError(null);
    else setAudioUploadError(null);

    try {
      const dataUrl = await prepareUploadDataUrl(file, mediaType);
      const res = await authenticatedFetch("/api/playground/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, fileName: file.name, mediaType }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.url !== "string") throw new Error(data?.error || "Upload endpoint ไม่ได้คืน URL ของไฟล์");

      if (mediaType === "image") {
        setImageUrl(data.url);
        updateDraftIdentity({ imageUrl: data.url });
      } else {
        setAudioUrl(data.url);
        updateDraftIdentity({ audioUrl: data.url });
      }
      toast({ title: "อัปโหลด R2 สำเร็จ", description: file.name });
    } catch (err) {
      const message = err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง";
      if (mediaType === "image") setImageUploadError(message);
      else setAudioUploadError(message);
      toast({ title: "อัปโหลดไม่สำเร็จ", description: message, variant: "destructive" });
    } finally {
      setUploadingMediaType(null);
    }
  };

  const validateDraft = () => {
    if (!title.trim() || !content.trim()) {
      toast({ title: "ข้อมูลยังไม่ครบ", description: "กรุณากรอกหัวข้อและเนื้อหา", variant: "destructive" });
      return false;
    }
    if (uploadingMediaType) {
      toast({ title: "กำลังอัปโหลดสื่อ", description: "กรุณารอให้อัปโหลดเสร็จก่อน", variant: "destructive" });
      return false;
    }
    if (imageUrl && imagePreviewError) {
      toast({ title: "รูปภาพยังใช้งานไม่ได้", description: "กรุณาเปลี่ยน URL หรืออัปโหลดรูปใหม่", variant: "destructive" });
      return false;
    }
    return true;
  };

  const buildPayload = (status: "draft" | "published") => ({
    title: title.trim(),
    summary: summary.trim(),
    content: content.trim(),
    categorySlug: categorySlug.trim() || "ai-news",
    tags: tagObjects,
    tagSlugs: tagObjects.map((tag) => tag.slug),
    status,
    imageUrl: imageUrl || null,
    audioUrl: audioUrl || null,
    sourceUrl: sourceUrl || null,
    sourceTitle: sourceTitle || title.trim(),
    contentType,
    contentFormat: isOriginal ? "markdown" : "plain",
    authorName: authorName.trim() || "Agent2Day Editorial Team",
    seoTitle: isOriginal ? seoTitle.trim() : "",
    metaDescription: isOriginal ? metaDescription.trim() : "",
    ...(status === "published" ? { publishedAt: draftArticle?.publishedAt || new Date().toISOString() } : {}),
  });

  const persistDraftState = (article: any, editingMode = draftArticle?.editingMode, preservePublished = false) => {
    setDraftArticle({
      ...(draftArticle ?? createBlankDraft(contentType)),
      articleId: article?.id ?? article?.articleId ?? draftArticle?.articleId,
      articleSlug: article?.slug ?? draftArticle?.articleSlug,
      articleStatus: preservePublished ? "published" : "draft",
      editingMode: editingMode ?? (isOriginal ? "deep_dive" : "news"),
      sourceTitle,
      sourceUrl,
      thaiTitle: title,
      thaiSummary: summary,
      thaiContent: content,
      tags: tagObjects.map((tag) => tag.name),
      categorySlug,
      imageUrl: imageUrl || null,
      audioUrl: audioUrl || null,
      authorName,
      seoTitle,
      metaDescription,
      contentType,
      contentFormat: isOriginal ? "markdown" : "plain",
    });
  };

  const handleSaveDraft = async () => {
    if (!validateDraft()) return;
    setIsSaving(true);
    try {
      const payload = buildPayload("draft");
      const preservePublishedArticle = Boolean(
        draftArticle?.articleId && isOriginal && draftArticle.articleStatus === "published",
      );
      const url = preservePublishedArticle
        ? `/api/articles/${draftArticle?.articleId}/long-form-draft`
        : draftArticle?.articleId
          ? `/api/articles/${draftArticle.articleId}`
          : "/api/articles";
      const method = preservePublishedArticle || draftArticle?.articleId ? "PATCH" : "POST";
      const draftPayload = preservePublishedArticle
        ? { ...payload, status: undefined, contentFormat: "markdown" }
        : payload;
      const res = await authenticatedFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftPayload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "บันทึกร่างไม่สำเร็จ");
      persistDraftState(
        data,
        preservePublishedArticle ? (isConversion ? "convert_to_deep_dive" : "deep_dive") : undefined,
        preservePublishedArticle,
      );
      toast({
        title: "บันทึกร่างแล้ว",
        description: preservePublishedArticle ? "ข่าวเดิมยังเผยแพร่อยู่จนกว่าจะเผยแพร่ Original" : "กลับมาแก้ไขต่อได้จากหน้าจัดการข่าว",
      });
    } catch (err) {
      toast({ title: "บันทึกร่างไม่สำเร็จ", description: err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!validateDraft()) return;
    setIsPublishing(true);
    try {
      const payload = buildPayload("published");
      const isExistingArticle = Boolean(draftArticle?.articleId);
      const res = await authenticatedFetch(isExistingArticle ? `/api/articles/${draftArticle?.articleId}` : "/api/articles", {
        method: isExistingArticle ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "เผยแพร่ไม่สำเร็จ");

      setDraftArticle(null);
      setSelectedArticle(null);
      toast({
        title: isOriginal ? "เผยแพร่ Agent2Day Original แล้ว" : isExistingArticle ? "อัปเดตข่าวแล้ว" : "เผยแพร่ข่าวแล้ว",
        description: data?.title ?? title,
      });
      setLocation("/admin/news");
    } catch (err) {
      toast({ title: "เผยแพร่ไม่สำเร็จ", description: err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง", variant: "destructive" });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleProviderChange = (provider: string) => {
    setAiProvider(provider);
    if (provider === "github") setAiModelName("gpt-4o");
    else if (provider === "gemini-paid" || provider === "gemini-free") setAiModelName("gemini-2.5-flash");
    else setAiModelName("google/gemini-2.5-flash");
  };

  const handleGenerateLongForm = async () => {
    if (!sourceUrl) {
      toast({ title: "ยังไม่มีแหล่งที่มา", description: "เพิ่ม Source URL ก่อนให้ AI ช่วยร่างบทความ", variant: "destructive" });
      return;
    }

    setIsGeneratingLongForm(true);
    setGroundedProposal(null);
    try {
      const res = await authenticatedFetch("/api/playground/grounded-long-form", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: aiProvider,
          modelName: aiModelName,
          sourceUrl,
          sourceTitle,
          currentTitle: title,
          maxTokens: 5000,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.markdown !== "string") throw new Error(data?.error || "สร้างร่างจากแหล่งที่มาไม่สำเร็จ");
      setGroundedProposal(data as GroundedProposal);
      toast({ title: "AI สร้างข้อเสนอร่างแล้ว", description: "ตรวจทานก่อนกดใช้ร่างนี้" });
    } catch (err) {
      toast({
        title: "AI ไม่ได้สร้างบทความ",
        description: err instanceof Error ? err.message : "ระบบอ่านแหล่งที่มาไม่สำเร็จ",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingLongForm(false);
    }
  };

  const insertMarkdown = (before: string, after: string, placeholder: string) => {
    const textarea = editorRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = content.slice(start, end) || placeholder;
    const nextContent = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
    setContent(nextContent);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  if (!draftArticle) {
    return (
      <Card>
        <CardContent className="flex min-h-[380px] flex-col items-center justify-center gap-6 px-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white">
            <SquarePen className="h-6 w-6" />
          </div>
          <div className="max-w-md">
            <h2 className="text-xl font-semibold text-slate-950">เริ่มงานเขียนใหม่</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">เขียนข่าวสั้นหรือบทความ Agent2Day Original พร้อมรูป เสียง SEO และร่างจากแหล่งที่มา</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button className="min-h-11 gap-2 bg-slate-900 text-white hover:bg-slate-800" onClick={() => setDraftArticle(createBlankDraft("news"))}>
              <FileText className="h-4 w-4" /> เขียนข่าวใหม่
            </Button>
            <Button variant="outline" className="min-h-11 gap-2 border-sky-200 bg-sky-50 text-sky-950 hover:bg-sky-100" onClick={() => setDraftArticle(createBlankDraft("deep_dive"))}>
              <BookOpen className="h-4 w-4 text-sky-700" /> เขียน Original ใหม่
            </Button>
          </div>
          <div className="flex flex-wrap justify-center gap-2 border-t pt-5">
            <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/rss")}><Radio className="mr-1.5 h-3.5 w-3.5" /> RSS Fetcher</Button>
            <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/playground")}><Sparkles className="mr-1.5 h-3.5 w-3.5" /> AI Playground</Button>
            <Button variant="ghost" size="sm" onClick={() => setLocation("/admin/news")}><FileText className="mr-1.5 h-3.5 w-3.5" /> จัดการข่าว</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-6">
        <Card>
          <CardHeader className="border-b pb-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  {isOriginal ? <BookOpen className="h-4 w-4 text-sky-700" /> : <SquarePen className="h-4 w-4" />}
                  {isConversion ? "แปลงข่าวเป็น Agent2Day Original" : isOriginal ? "Agent2Day Original Editor" : "News Editor"}
                </CardTitle>
                <p className="mt-1 text-xs text-slate-600">
                  {isConversion ? "ข่าวเดิมจะยังอยู่บนเว็บไซต์จนกว่าจะกดเผยแพร่ Original" : "บันทึกร่างได้ก่อนเผยแพร่จริง"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border bg-slate-50 p-1" aria-label="เลือกประเภทเนื้อหา">
                  <Button type="button" size="sm" variant={contentType === "news" ? "default" : "ghost"} className="h-9" onClick={() => setContentType("news")} disabled={isConversion}>ข่าว</Button>
                  <Button type="button" size="sm" variant={contentType === "deep_dive" ? "default" : "ghost"} className="h-9" onClick={() => setContentType("deep_dive")}>Original</Button>
                </div>
                <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => { setDraftArticle(null); setSelectedArticle(null); }} aria-label="ปิดร่าง">
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 pt-5">
            <div className="space-y-1.5">
              <Label htmlFor="draft-title">หัวข้อ</Label>
              <Input id="draft-title" value={title} onChange={(event) => setTitle(event.target.value)} className="min-h-11 text-base font-medium" />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="draft-summary">คำโปรย</Label>
                <span className="text-xs text-slate-500">{summary.length}/1,000</span>
              </div>
              <textarea
                id="draft-summary"
                value={summary}
                maxLength={1000}
                onChange={(event) => setSummary(event.target.value)}
                className="min-h-[108px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base leading-7 text-slate-950 outline-none focus-visible:border-sky-600 focus-visible:ring-2 focus-visible:ring-sky-600/20"
              />
            </div>
            <div className="space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <Label htmlFor="draft-content">เนื้อหา{isOriginal ? " Markdown" : ""}</Label>
                {isOriginal ? (
                  <div className="inline-flex self-start rounded-lg border bg-slate-50 p-1">
                    <Button type="button" size="sm" variant={editorView === "write" ? "default" : "ghost"} className="h-9 gap-1.5" onClick={() => setEditorView("write")}><PenLine className="h-3.5 w-3.5" /> เขียน</Button>
                    <Button type="button" size="sm" variant={editorView === "preview" ? "default" : "ghost"} className="h-9 gap-1.5" onClick={() => setEditorView("preview")}><Eye className="h-3.5 w-3.5" /> Preview</Button>
                  </div>
                ) : null}
              </div>
              {isOriginal && editorView === "write" ? (
                <div className="flex flex-wrap gap-1 rounded-lg border border-b-0 bg-slate-50 p-2" role="toolbar" aria-label="เครื่องมือ Markdown">
                  <Button type="button" variant="ghost" size="icon" className="h-10 w-10" onClick={() => insertMarkdown("## ", "", "หัวข้อหลัก")} aria-label="หัวข้อระดับ 2"><Heading2 className="h-4 w-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" className="h-10 w-10" onClick={() => insertMarkdown("### ", "", "หัวข้อย่อย")} aria-label="หัวข้อระดับ 3"><Heading3 className="h-4 w-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" className="h-10 w-10" onClick={() => insertMarkdown("**", "**", "ข้อความสำคัญ")} aria-label="ตัวหนา"><Bold className="h-4 w-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" className="h-10 w-10" onClick={() => insertMarkdown("- ", "", "รายการ")} aria-label="รายการหัวข้อ"><List className="h-4 w-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" className="h-10 w-10" onClick={() => insertMarkdown("> ", "", "ข้อความอ้างอิง")} aria-label="ข้อความอ้างอิง"><Quote className="h-4 w-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" className="h-10 w-10" onClick={() => insertMarkdown("[", "](https://example.com)", "ข้อความลิงก์")} aria-label="เพิ่มลิงก์"><Link2 className="h-4 w-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" className="h-10 w-10" onClick={() => insertMarkdown("![", "](https://example.com/image.jpg)", "คำอธิบายภาพ")} aria-label="แทรกรูปในบทความ"><ImagePlus className="h-4 w-4" /></Button>
                </div>
              ) : null}
              {editorView === "write" || !isOriginal ? (
                <textarea
                  ref={editorRef}
                  id="draft-content"
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  className={`min-h-[560px] w-full border border-slate-300 bg-white px-4 py-3 text-base leading-8 text-slate-950 outline-none focus-visible:border-sky-600 focus-visible:ring-2 focus-visible:ring-sky-600/20 ${isOriginal ? "rounded-b-lg rounded-t-none" : "rounded-lg"}`}
                />
              ) : (
                <div className="min-h-[560px] rounded-lg border bg-white px-5 py-6">
                  <div className="thai-reading prose prose-lg max-w-none text-pretty prose-headings:text-balance prose-a:text-sky-700 prose-blockquote:border-sky-600">
                    {content.trim() ? <MarkdownArticle content={content} format="markdown" /> : <p className="text-slate-500">ยังไม่มีเนื้อหาสำหรับ Preview</p>}
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><UploadCloud className="h-4 w-4" /> รูปปกและเสียงอ่าน</CardTitle></CardHeader>
          <CardContent className="grid gap-5 lg:grid-cols-2">
            <section className="space-y-3 border-t pt-4 lg:border-r lg:border-t-0 lg:pr-5">
              <div className="flex items-center justify-between"><Label className="flex items-center gap-2"><ImagePlus className="h-4 w-4" /> รูปปก</Label>{imageUrl ? <Button type="button" variant="ghost" size="icon" className="h-10 w-10" onClick={() => { setImageUrl(""); updateDraftIdentity({ imageUrl: null }); }} aria-label="ลบรูปปก"><X className="h-4 w-4" /></Button> : null}</div>
              {imageUrl ? <img src={imageUrl} alt="ตัวอย่างรูปปก" className="aspect-video w-full rounded-lg object-cover" onError={() => setImagePreviewError(true)} /> : <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed text-sm text-slate-500">ยังไม่มีรูปปก</div>}
              <Input value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="Image URL" />
              <Input type="file" accept="image/*" disabled={uploadingMediaType !== null} onChange={(event) => void handleUpload(event.currentTarget.files?.[0], "image")} />
              {imageUploadError ? <p role="alert" className="text-xs text-red-700">{imageUploadError}</p> : null}
            </section>
            <section className="space-y-3 border-t pt-4 lg:border-t-0">
              <div className="flex items-center justify-between"><Label className="flex items-center gap-2"><Music className="h-4 w-4" /> เสียงอ่าน</Label>{audioUrl ? <Button type="button" variant="ghost" size="icon" className="h-10 w-10" onClick={() => { setAudioUrl(""); updateDraftIdentity({ audioUrl: null }); }} aria-label="ลบเสียงอ่าน"><X className="h-4 w-4" /></Button> : null}</div>
              {audioUrl ? <audio src={audioUrl} controls className="w-full" /> : <div className="flex h-32 items-center justify-center rounded-lg border border-dashed text-sm text-slate-500">ยังไม่มีไฟล์เสียง</div>}
              <Input value={audioUrl} onChange={(event) => setAudioUrl(event.target.value)} placeholder="Audio URL" />
              <Input type="file" accept="audio/*" disabled={uploadingMediaType !== null} onChange={(event) => void handleUpload(event.currentTarget.files?.[0], "audio")} />
              {audioUploadError ? <p role="alert" className="text-xs text-red-700">{audioUploadError}</p> : null}
            </section>
          </CardContent>
        </Card>
      </div>

      <aside className="min-w-0 space-y-6">
        {isOriginal ? (
          <Card>
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-base"><Sparkles className="h-4 w-4 text-sky-700" /> AI จากแหล่งที่มา</CardTitle>
              <p className="text-xs leading-5 text-slate-600">ระบบจะดึง Source URL ก่อน หากอ่านแหล่งไม่ได้จะไม่เรียก AI</p>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="space-y-1.5"><Label>Provider</Label><Select value={aiProvider} onValueChange={handleProviderChange}><SelectTrigger className="min-h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="openrouter">OpenRouter</SelectItem><SelectItem value="github">GitHub Models</SelectItem><SelectItem value="gemini-paid">Gemini Paid</SelectItem><SelectItem value="gemini-free">Gemini Free</SelectItem></SelectContent></Select></div>
              <div className="space-y-1.5"><Label htmlFor="long-form-model">Model</Label><Input id="long-form-model" value={aiModelName} onChange={(event) => setAiModelName(event.target.value)} /></div>
              <Button type="button" variant="outline" className="min-h-11 w-full gap-2 border-sky-200 bg-sky-50 text-sky-950 hover:bg-sky-100" onClick={handleGenerateLongForm} disabled={isGeneratingLongForm || !sourceUrl}>
                {isGeneratingLongForm ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-sky-700" />}
                {isGeneratingLongForm ? "กำลังอ่านแหล่งและสร้างร่าง…" : "ให้ AI ช่วยร่างบทความยาว"}
              </Button>
              {!sourceUrl ? <p className="text-xs text-amber-800">เพิ่ม Source URL ในส่วนเผยแพร่ก่อนใช้ AI</p> : null}
              {groundedProposal ? (
                <div className="space-y-3 border-t pt-4" aria-live="polite">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800"><SearchCheck className="h-4 w-4" /> อ่านแหล่งที่มาสำเร็จ</div>
                  <p className="text-xs leading-5 text-slate-600">{groundedProposal.sourceCharacterCount.toLocaleString()} ตัวอักษร · {groundedProposal.provider}</p>
                  <div className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs leading-6 text-slate-700">{groundedProposal.markdown.slice(0, 1800)}{groundedProposal.markdown.length > 1800 ? "…" : ""}</div>
                  <Button className="min-h-11 w-full gap-2 bg-slate-900 text-white hover:bg-slate-800" onClick={() => { setContent(groundedProposal.markdown); setGroundedProposal(null); setEditorView("preview"); }}><PenLine className="h-4 w-4" /> ใช้ร่างนี้</Button>
                  <Button variant="ghost" className="min-h-11 w-full" onClick={() => setGroundedProposal(null)}>ไม่ใช้ร่างนี้</Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {isOriginal ? (
          <Card>
            <CardHeader className="border-b pb-4"><CardTitle className="text-base">SEO</CardTitle></CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="space-y-1.5"><div className="flex items-center justify-between"><Label htmlFor="seo-title">SEO title</Label><span className="text-xs text-slate-500">{seoTitle.length}/70</span></div><Input id="seo-title" value={seoTitle} maxLength={240} onChange={(event) => setSeoTitle(event.target.value)} placeholder={title || "หัวข้อสำหรับผลค้นหา"} /></div>
              <div className="space-y-1.5"><div className="flex items-center justify-between"><Label htmlFor="meta-description">Meta description</Label><span className="text-xs text-slate-500">{metaDescription.length}/160</span></div><textarea id="meta-description" value={metaDescription} maxLength={320} onChange={(event) => setMetaDescription(event.target.value)} placeholder={summary || "คำอธิบายสำหรับผลค้นหา"} className="min-h-24 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-6 text-slate-950 outline-none focus-visible:border-sky-600 focus-visible:ring-2 focus-visible:ring-sky-600/20" /></div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="break-words text-sm font-medium text-sky-800">{seoTitle || title || "หัวข้อบทความ"}</div>
                <div className="mt-1 break-all text-xs text-emerald-800">agent2day.thaiagentstudio.com{canonicalPath}</div>
                <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{metaDescription || summary || "คำอธิบายบทความจะแสดงที่นี่"}</p>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader className="border-b pb-4"><CardTitle className="text-base">เผยแพร่</CardTitle></CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="space-y-1.5"><Label htmlFor="draft-author">ผู้เขียน</Label><Input id="draft-author" value={authorName} onChange={(event) => setAuthorName(event.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="draft-category">Category slug</Label><Input id="draft-category" value={categorySlug} onChange={(event) => setCategorySlug(event.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="draft-tags">Tags</Label><Input id="draft-tags" value={tagsInput} onChange={(event) => setTagsInput(event.target.value)} placeholder="AI, Technology" /></div>
            {showSourceFields ? (
              <div className="space-y-4 border-t pt-4">
                <div className="space-y-1.5"><Label htmlFor="draft-source-title">ชื่อแหล่งที่มา</Label><Input id="draft-source-title" value={sourceTitle} onChange={(event) => setSourceTitle(event.target.value)} /></div>
                <div className="space-y-1.5"><Label htmlFor="draft-source-url">Source URL</Label><Input id="draft-source-url" value={sourceUrl} onChange={(event) => { setSourceUrl(event.target.value); setGroundedProposal(null); }} />{sourceUrl ? <a href={sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 break-all text-xs text-sky-800 hover:underline"><ExternalLink className="h-3 w-3 shrink-0" /> เปิดแหล่งที่มา</a> : null}</div>
              </div>
            ) : <Button variant="ghost" className="min-h-11 w-full text-sm text-slate-600" onClick={() => setShowSourceFields(true)}>+ เพิ่มแหล่งที่มา</Button>}
            <div className="grid gap-2 border-t pt-4">
              <Button variant="outline" className="min-h-11 gap-2" onClick={handleSaveDraft} disabled={isSaving || isPublishing || uploadingMediaType !== null}>{isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} บันทึกร่าง</Button>
              <Button className="min-h-11 gap-2 bg-slate-900 text-white hover:bg-slate-800" onClick={handlePublish} disabled={isSaving || isPublishing || uploadingMediaType !== null}>{isPublishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {isOriginal ? "เผยแพร่ Original" : "เผยแพร่ข่าว"}</Button>
            </div>
            {isConversion ? <p className="text-xs leading-5 text-slate-600">เมื่อเผยแพร่แล้ว URL ข่าวเดิมจะพาไปยังหน้า Original อัตโนมัติ</p> : null}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
