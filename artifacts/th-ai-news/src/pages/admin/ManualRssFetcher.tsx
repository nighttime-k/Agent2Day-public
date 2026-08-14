import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { CalendarDays, ExternalLink, Loader2, Pencil, Plus, Radio, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useEditorialWorkspace } from "./EditorialWorkspaceContext";

interface RssPreset {
  id: string;
  name: string;
  url: string;
  createdAt?: string;
  updatedAt?: string;
}

interface FetchedRssArticle {
  title: string;
  link: string;
  publishedAt: string | null;
  content: string;
  sourceTitle?: string;
}

interface ManualRssFetcherProps {
  authenticatedFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

function formatDate(value: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function ManualRssFetcher({ authenticatedFetch }: ManualRssFetcherProps) {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { setSelectedArticle } = useEditorialWorkspace();
  const [presets, setPresets] = useState<RssPreset[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [presetName, setPresetName] = useState("");
  const [presetUrl, setPresetUrl] = useState("");
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [articles, setArticles] = useState<FetchedRssArticle[]>([]);
  const [isLoadingPresets, setIsLoadingPresets] = useState(false);
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [isFetchingFeed, setIsFetchingFeed] = useState(false);

  const selectedPreset = useMemo(
    () => presets.find((preset) => preset.id === selectedPresetId) ?? null,
    [presets, selectedPresetId],
  );

  const loadPresets = async () => {
    setIsLoadingPresets(true);
    try {
      const res = await authenticatedFetch("/api/rss-fetcher/presets");
      if (!res.ok) throw new Error("โหลด RSS presets ไม่สำเร็จ");
      const data = (await res.json()) as RssPreset[];
      setPresets(data);
      if (!selectedPresetId && data.length > 0) {
        setSelectedPresetId(data[0].id);
      }
    } catch (err) {
      toast({
        title: "โหลด preset ไม่สำเร็จ",
        description: err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง",
        variant: "destructive",
      });
    } finally {
      setIsLoadingPresets(false);
    }
  };

  useEffect(() => {
    loadPresets();
  }, []);

  const resetPresetForm = () => {
    setPresetName("");
    setPresetUrl("");
    setEditingPresetId(null);
  };

  const handleSubmitPreset = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSavingPreset(true);
    try {
      const url = editingPresetId ? `/api/rss-fetcher/presets/${editingPresetId}` : "/api/rss-fetcher/presets";
      const res = await authenticatedFetch(url, {
        method: editingPresetId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: presetName, url: presetUrl }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || "บันทึก preset ไม่สำเร็จ");
      }

      toast({
        title: editingPresetId ? "อัปเดต preset แล้ว" : "เพิ่ม RSS preset แล้ว",
        description: presetName,
      });
      resetPresetForm();
      await loadPresets();
    } catch (err) {
      toast({
        title: "บันทึก preset ไม่สำเร็จ",
        description: err instanceof Error ? err.message : "ตรวจสอบ URL แล้วลองใหม่",
        variant: "destructive",
      });
    } finally {
      setIsSavingPreset(false);
    }
  };

  const handleEditPreset = (preset: RssPreset) => {
    setEditingPresetId(preset.id);
    setPresetName(preset.name);
    setPresetUrl(preset.url);
  };

  const handleDeletePreset = async (preset: RssPreset) => {
    if (!window.confirm(`ลบ preset "${preset.name}" หรือไม่?`)) return;
    try {
      const res = await authenticatedFetch(`/api/rss-fetcher/presets/${preset.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("ลบ preset ไม่สำเร็จ");
      setArticles([]);
      if (selectedPresetId === preset.id) setSelectedPresetId("");
      await loadPresets();
    } catch (err) {
      toast({
        title: "ลบ preset ไม่สำเร็จ",
        description: err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง",
        variant: "destructive",
      });
    }
  };

  const handleFetchFeed = async () => {
    if (!selectedPreset) return;
    setIsFetchingFeed(true);
    try {
      const params = new URLSearchParams({ url: selectedPreset.url });
      const res = await authenticatedFetch(`/api/rss-fetcher?${params.toString()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || "ดึง RSS feed ไม่สำเร็จ");
      }
      const data = await res.json();
      setArticles(data.articles ?? []);
      toast({
        title: "ดึงข่าวสำเร็จ",
        description: `${data.articles?.length ?? 0} รายการจาก ${selectedPreset.name}`,
      });
    } catch (err) {
      toast({
        title: "ดึง RSS ไม่สำเร็จ",
        description: err instanceof Error ? err.message : "แหล่งข่าวอาจไม่ตอบสนอง",
        variant: "destructive",
      });
    } finally {
      setIsFetchingFeed(false);
    }
  };

  const handleSelectArticle = (article: FetchedRssArticle) => {
    setSelectedArticle({
      title: article.title,
      url: article.link,
      content: article.content,
      publishedAt: article.publishedAt,
      sourceTitle: article.sourceTitle || selectedPreset?.name,
      selectedAt: new Date().toISOString(),
    });
    setLocation("/admin/playground");
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
      <div className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Radio className="h-4 w-4" />
              RSS Presets
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitPreset} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="preset-name">ชื่อแหล่งข่าว</Label>
                <Input
                  id="preset-name"
                  value={presetName}
                  onChange={(event) => setPresetName(event.target.value)}
                  placeholder="TechCrunch AI"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="preset-url">RSS URL</Label>
                <Input
                  id="preset-url"
                  type="url"
                  value={presetUrl}
                  onChange={(event) => setPresetUrl(event.target.value)}
                  placeholder="https://example.com/feed.xml"
                  required
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" className="gap-2" disabled={isSavingPreset}>
                  {isSavingPreset ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  {editingPresetId ? "บันทึก" : "เพิ่ม"}
                </Button>
                {editingPresetId ? (
                  <Button type="button" variant="outline" onClick={resetPresetForm}>
                    ยกเลิก
                  </Button>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">รายการ preset</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoadingPresets ? (
              <div className="py-6 text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                กำลังโหลด
              </div>
            ) : presets.length === 0 ? (
              <div className="py-6 text-sm text-muted-foreground">ยังไม่มี preset</div>
            ) : (
              presets.map((preset) => (
                <div key={preset.id} className="border rounded-md p-3 space-y-2 bg-white">
                  <div className="font-medium text-sm">{preset.name}</div>
                  <div className="text-xs text-muted-foreground break-all">{preset.url}</div>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => handleEditPreset(preset)} aria-label={`แก้ไข preset ${preset.name}`}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => handleDeletePreset(preset)} aria-label={`ลบ preset ${preset.name}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-1.5 min-w-0 lg:max-w-xl">
              <Label>เลือก feed</Label>
              <Select value={selectedPresetId} onValueChange={setSelectedPresetId}>
                <SelectTrigger>
                  <SelectValue placeholder="เลือก RSS preset" />
                </SelectTrigger>
                <SelectContent>
                  {presets.map((preset) => (
                    <SelectItem key={preset.id} value={preset.id}>
                      {preset.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedPreset ? (
                <div className="text-xs text-muted-foreground break-all">{selectedPreset.url}</div>
              ) : null}
            </div>
            <Button onClick={handleFetchFeed} disabled={!selectedPreset || isFetchingFeed} className="gap-2">
              {isFetchingFeed ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />}
              Fetch
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="border rounded-md overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>หัวข้อ</TableHead>
                  <TableHead className="w-[180px]">วันที่</TableHead>
                  <TableHead className="w-[110px]">ลิงก์</TableHead>
                  <TableHead className="w-[110px] text-right">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {articles.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="h-32 text-center text-muted-foreground">
                      เลือก preset แล้วกด Fetch
                    </TableCell>
                  </TableRow>
                ) : (
                  articles.map((article) => (
                    <TableRow key={`${article.link}-${article.title}`}>
                      <TableCell>
                        <div className="font-medium leading-snug">{article.title}</div>
                        <div className="text-xs text-muted-foreground line-clamp-2 mt-1">
                          {article.content || "ไม่มีเนื้อหาย่อจาก feed"}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {formatDate(article.publishedAt)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <a href={article.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline">
                          เปิด <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" onClick={() => handleSelectArticle(article)}>
                          Select
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
