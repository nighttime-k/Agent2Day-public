import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { FileText, Image, Loader2, Mic, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useEditorialWorkspace } from "./EditorialWorkspaceContext";

interface AiPlaygroundProps {
  authenticatedFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

interface TextGenerationMeta {
  provider: string;
  requestedModel: string;
  resolvedModel: string;
  finishReason?: string | null;
  responseId?: string | null;
  promptTokens?: number;
  completionTokens?: number;
}

interface ProviderCheckResult {
  ok: boolean;
  message: string;
  latencyMs?: number | null;
}

const TEXT_REQUEST_TIMEOUT_MS = 100_000;

function extractTitleFromOutput(output: string, fallbackTitle: string) {
  try {
    const parsed = JSON.parse(output);
    return String(parsed.thTitle || parsed.title || fallbackTitle);
  } catch {
    const firstLine = output.split("\n").map((line) => line.trim()).find(Boolean);
    if (!firstLine) return fallbackTitle;
    return firstLine.replace(/^#+\s*/, "").slice(0, 160);
  }
}

function extractContentFromOutput(output: string) {
  try {
    const parsed = JSON.parse(output);
    return String(parsed.thContent || parsed.content || parsed.text || output);
  } catch {
    return output;
  }
}

function extractSummaryFromOutput(output: string) {
  try {
    const parsed = JSON.parse(output);
    return String(parsed.thSummary || parsed.summary || "").trim();
  } catch {
    return "";
  }
}

function extractImagePromptFromOutput(output: string, fallback: string) {
  try {
    const parsed = JSON.parse(output);
    return String(parsed.imagePrompt || fallback);
  } catch {
    return fallback;
  }
}

export default function AiPlayground({ authenticatedFetch }: AiPlaygroundProps) {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const { selectedArticle, setDraftArticle } = useEditorialWorkspace();
  const [provider, setProvider] = useState("openrouter");
  const [modelName, setModelName] = useState("google/gemini-2.5-flash");
  const [systemInstruction, setSystemInstruction] = useState(
    "คุณเป็นบรรณาธิการข่าวเทคโนโลยีภาษาไทย สรุปให้ชัด กระชับ และรักษาข้อเท็จจริงจากต้นฉบับ",
  );
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(1600);
  const [generatedText, setGeneratedText] = useState("");
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);
  const [isGeneratingText, setIsGeneratingText] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [textGenerationError, setTextGenerationError] = useState<string | null>(null);
  const [textGenerationMeta, setTextGenerationMeta] = useState<TextGenerationMeta | null>(null);
  const [textGenerationElapsedSeconds, setTextGenerationElapsedSeconds] = useState(0);
  const [isCheckingOpenRouter, setIsCheckingOpenRouter] = useState(false);
  const [openRouterCheck, setOpenRouterCheck] = useState<ProviderCheckResult | null>(null);
  const textAbortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isGeneratingText) {
      setTextGenerationElapsedSeconds(0);
      return;
    }

    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      setTextGenerationElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isGeneratingText]);

  useEffect(() => () => textAbortControllerRef.current?.abort(), []);

  const handleProviderChange = (value: string) => {
    setProvider(value);
    setTextGenerationError(null);
    setTextGenerationMeta(null);
    setOpenRouterCheck(null);
    if (value === "github") {
      setModelName("gpt-4o");
      return;
    }

    if (value === "gemini-paid" || value === "gemini-free") {
      setModelName("gemini-2.5-flash");
      return;
    }

    setModelName("google/gemini-2.5-flash");
  };

  const handleTextGeneration = async () => {
    if (!selectedArticle) return;
    const controller = new AbortController();
    textAbortControllerRef.current?.abort();
    textAbortControllerRef.current = controller;
    let didTimeOut = false;
    const timeout = window.setTimeout(() => {
      didTimeOut = true;
      controller.abort();
    }, TEXT_REQUEST_TIMEOUT_MS);
    setIsGeneratingText(true);
    setTextGenerationError(null);
    setTextGenerationMeta(null);
    try {
      const prompt = `ข่าวต้นฉบับ:
Title: ${selectedArticle.title}
URL: ${selectedArticle.url}
Content:
${selectedArticle.content}

โปรดสรุปและเรียบเรียงเป็นภาษาไทยสำหรับเว็บไซต์ข่าวเทคโนโลยี ส่งออกเป็น JSON เท่านั้น:
{
  "thTitle": "หัวข้อข่าวภาษาไทย",
  "thSummary": "สรุปข่าวภาษาไทย 2-3 ประโยค",
  "thContent": "เนื้อหาข่าวภาษาไทย 3-6 ย่อหน้า",
  "imagePrompt": "English prompt for a realistic technology news illustration without text or watermark"
}`;

      const res = await authenticatedFetch("/api/playground/text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          modelName,
          systemInstruction,
          prompt,
          temperature,
          maxTokens,
        }),
        signal: controller.signal,
      });
      const responseText = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(responseText);
      } catch {
        // Reverse proxies can return a plain-text or HTML timeout response.
      }
      if (!res.ok) throw new Error(data?.error || `API ตอบกลับ HTTP ${res.status}`);
      if (typeof data?.text !== "string" || !data.text.trim()) throw new Error("API ตอบกลับสำเร็จแต่ไม่มีข้อความ");

      setGeneratedText(data.text);
      setTextGenerationMeta({
        provider: data.provider || provider,
        requestedModel: modelName,
        resolvedModel: data.resolvedModel || data.modelName || modelName,
        finishReason: data.finishReason,
        responseId: data.responseId,
        promptTokens: data.usage?.prompt_tokens,
        completionTokens: data.usage?.completion_tokens,
      });
      toast({
        title: "สร้างข้อความสำเร็จ",
        description: `${provider} / ${data.resolvedModel || modelName}`,
      });
    } catch (err) {
      const message = err instanceof DOMException && err.name === "AbortError"
        ? didTimeOut ? "AI provider ใช้เวลานานเกิน 100 วินาที ระบบจึงหยุดคำขอ" : "ยกเลิกคำขอแล้ว"
        : err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง";
      setTextGenerationError(message);
      toast({
        title: "สร้างข้อความไม่สำเร็จ",
        description: message,
        variant: "destructive",
      });
    } finally {
      window.clearTimeout(timeout);
      if (textAbortControllerRef.current === controller) textAbortControllerRef.current = null;
      setIsGeneratingText(false);
    }
  };

  const handleCancelTextGeneration = () => {
    textAbortControllerRef.current?.abort();
  };

  const handleCheckOpenRouter = async () => {
    setIsCheckingOpenRouter(true);
    setOpenRouterCheck(null);
    try {
      const res = await authenticatedFetch("/api/playground/openrouter-status");
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || `API ตอบกลับ HTTP ${res.status}`);
      setOpenRouterCheck({
        ok: Boolean(data.ok),
        message: String(data.message || "ไม่ได้รับรายละเอียดจาก OpenRouter"),
        latencyMs: typeof data.latencyMs === "number" ? data.latencyMs : null,
      });
    } catch (err) {
      setOpenRouterCheck({ ok: false, message: err instanceof Error ? err.message : "ตรวจ OpenRouter ไม่สำเร็จ" });
    } finally {
      setIsCheckingOpenRouter(false);
    }
  };

  const handleImageGeneration = async () => {
    if (!selectedArticle) return;
    setIsGeneratingImage(true);
    try {
      const fallbackPrompt = `Realistic technology news illustration for: ${selectedArticle.title}`;
      const prompt = extractImagePromptFromOutput(generatedText, fallbackPrompt);
      const res = await authenticatedFetch("/api/playground/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Image generation failed");
      setGeneratedImageUrl(data.imageUrl);
      toast({
        title: "สร้างรูปและอัปโหลด R2 แล้ว",
        description: data.modelName || "image model",
      });
    } catch (err) {
      toast({
        title: "สร้างรูปไม่สำเร็จ",
        description: err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleAudioGeneration = async () => {
    const text = generatedText ? extractContentFromOutput(generatedText) : "";
    if (!text) {
      toast({
        title: "ยังไม่มีข้อความภาษาไทย",
        description: "กด Translate/Summarize ก่อนสร้างเสียง",
        variant: "destructive",
      });
      return;
    }

    setIsGeneratingAudio(true);
    try {
      const res = await authenticatedFetch("/api/playground/audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          provider: provider === "gemini-free" ? "gemini-free" : "gemini-paid",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Audio generation failed");
      setGeneratedAudioUrl(data.audioUrl);
      toast({
        title: "สร้างเสียงและอัปโหลด R2 แล้ว",
        description: data.modelName || "audio model",
      });
    } catch (err) {
      toast({
        title: "สร้างเสียงไม่สำเร็จ",
        description: err instanceof Error ? err.message : "โปรดลองใหม่อีกครั้ง",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const handleSendToDraft = () => {
    if (!selectedArticle || !generatedText) {
      toast({
        title: "ยังส่งเข้า Draft ไม่ได้",
        description: "ต้องมีข้อความที่ generate แล้วก่อน",
        variant: "destructive",
      });
      return;
    }

    setDraftArticle({
      sourceTitle: selectedArticle.title,
      sourceUrl: selectedArticle.url,
      thaiTitle: extractTitleFromOutput(generatedText, selectedArticle.title),
      thaiSummary: extractSummaryFromOutput(generatedText),
      thaiContent: extractContentFromOutput(generatedText),
      tags: ["AI", "Technology"],
      categorySlug: "ai-news",
      imageUrl: generatedImageUrl,
      audioUrl: generatedAudioUrl,
      createdAt: new Date().toISOString(),
    });
    setLocation("/admin/draft");
  };

  if (!selectedArticle) {
    return (
      <Card>
        <CardContent className="min-h-[360px] flex flex-col items-center justify-center gap-4 text-center">
          <FileText className="h-10 w-10 text-muted-foreground" />
          <div>
            <h2 className="text-lg font-semibold">ยังไม่ได้เลือกข่าวจาก RSS</h2>
            <p className="text-sm text-muted-foreground mt-1">เลือก article จาก Manual RSS Fetcher ก่อนเริ่มทำงานใน Playground</p>
          </div>
          <Button onClick={() => setLocation("/admin/rss")}>ไปที่ RSS Fetcher</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Selected Article
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Title</Label>
              <div className="mt-1 text-xl font-semibold leading-snug">{selectedArticle.title}</div>
            </div>
            <div>
              <Label>Original URL</Label>
              <a href={selectedArticle.url} target="_blank" rel="noreferrer" className="block mt-1 text-sm text-blue-700 hover:underline break-all">
                {selectedArticle.url}
              </a>
            </div>
            <div>
              <Label>Raw Content</Label>
              <div className="mt-2 min-h-[260px] whitespace-pre-wrap rounded-md border bg-stone-50 p-4 text-sm leading-7 text-stone-800">
                {selectedArticle.content || "Feed นี้ไม่มี raw content แนบมา"}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              Workspace Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Button className="gap-2" variant={isGeneratingText ? "outline" : "default"} onClick={isGeneratingText ? handleCancelTextGeneration : handleTextGeneration}>
                {isGeneratingText ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {isGeneratingText ? `ยกเลิก · ${textGenerationElapsedSeconds}s` : "Translate/Summarize"}
              </Button>
              <Button variant="outline" className="gap-2" onClick={handleImageGeneration} disabled={isGeneratingImage}>
                {isGeneratingImage ? <Loader2 className="h-4 w-4 animate-spin" /> : <Image className="h-4 w-4" />}
                Generate Image
              </Button>
              <Button variant="outline" className="gap-2" onClick={handleAudioGeneration} disabled={isGeneratingAudio || !generatedText}>
                {isGeneratingAudio ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
                Generate Audio
              </Button>
              <Button variant="secondary" className="gap-2" onClick={handleSendToDraft} disabled={!generatedText}>
                <Send className="h-4 w-4" />
                Send to Draft
              </Button>
            </div>
            {isGeneratingText ? (
              <p role="status" aria-live="polite" className="mt-4 border-t pt-4 text-sm text-muted-foreground">
                กำลังส่งคำขอไป {provider} ด้วยโมเดล {modelName}… ปุ่มด้านบนสามารถใช้ยกเลิกได้
              </p>
            ) : null}
            {textGenerationError ? (
              <div role="alert" className="mt-4 rounded-md border border-red-200 px-4 py-3 text-sm text-red-800">
                <div className="font-semibold">AI provider/API ตอบกลับไม่สำเร็จ</div>
                <p className="mt-1 break-words leading-6">{textGenerationError}</p>
              </div>
            ) : null}
            {textGenerationMeta ? (
              <div role="status" className="mt-4 rounded-md border border-emerald-200 px-4 py-3 text-sm text-emerald-900">
                <div className="font-semibold">ได้รับคำตอบแล้ว</div>
                <p className="mt-1 break-words leading-6">
                  {textGenerationMeta.provider} · {textGenerationMeta.resolvedModel}
                  {textGenerationMeta.finishReason ? ` · ${textGenerationMeta.finishReason}` : ""}
                  {typeof textGenerationMeta.promptTokens === "number" ? ` · ${textGenerationMeta.promptTokens.toLocaleString()} input tokens` : ""}
                  {typeof textGenerationMeta.completionTokens === "number" ? ` · ${textGenerationMeta.completionTokens.toLocaleString()} output tokens` : ""}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Generated Workspace Output</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <textarea
              value={generatedText}
              onChange={(event) => setGeneratedText(event.target.value)}
              placeholder="ผลลัพธ์ภาษาไทยจาก AI จะแสดงที่นี่ และสามารถแก้ไขก่อนส่งเข้า Draft ได้"
              className="min-h-[300px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm leading-7 shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
            />

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-md border bg-stone-50 p-3 min-h-[180px]">
                <Label>Image Preview</Label>
                {generatedImageUrl ? (
                  <img src={generatedImageUrl} alt="Generated news visual" className="mt-3 aspect-video w-full rounded-md object-cover" />
                ) : (
                  <div className="mt-3 flex aspect-video items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground">
                    ยังไม่มีรูปภาพ
                  </div>
                )}
              </div>
              <div className="rounded-md border bg-stone-50 p-3 min-h-[180px]">
                <Label>Audio Preview</Label>
                {generatedAudioUrl ? (
                  <audio src={generatedAudioUrl} controls className="mt-4 w-full" />
                ) : (
                  <div className="mt-3 flex h-28 items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground">
                    ยังไม่มีเสียง
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle className="text-base">AI Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>AI Provider</Label>
            <Select value={provider} onValueChange={handleProviderChange}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="openrouter">OpenRouter</SelectItem>
                <SelectItem value="github">GitHub Models</SelectItem>
                <SelectItem value="gemini-paid">Gemini (Paid)</SelectItem>
                <SelectItem value="gemini-free">Gemini (Free)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {provider === "openrouter" ? (
            <div className="space-y-2 border-y py-4">
              <Button type="button" variant="outline" className="min-h-11 w-full gap-2" onClick={handleCheckOpenRouter} disabled={isCheckingOpenRouter}>
                {isCheckingOpenRouter ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {isCheckingOpenRouter ? "กำลังตรวจ OpenRouter…" : "ตรวจการเชื่อมต่อ OpenRouter"}
              </Button>
              {openRouterCheck ? (
                <p role={openRouterCheck.ok ? "status" : "alert"} className={`text-xs leading-5 ${openRouterCheck.ok ? "text-emerald-800" : "text-red-800"}`}>
                  {openRouterCheck.ok ? "เชื่อมต่อได้" : "เชื่อมต่อไม่ได้"}: {openRouterCheck.message}
                  {typeof openRouterCheck.latencyMs === "number" ? ` (${openRouterCheck.latencyMs} ms)` : ""}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="model-name">Model Name</Label>
            <Input id="model-name" value={modelName} onChange={(event) => setModelName(event.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="system-instruction">System Instruction</Label>
            <textarea
              id="system-instruction"
              value={systemInstruction}
              onChange={(event) => setSystemInstruction(event.target.value)}
              className="min-h-[180px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="temperature">Temperature</Label>
              <span className="text-sm font-mono text-muted-foreground">{temperature.toFixed(1)}</span>
            </div>
            <input
              id="temperature"
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={temperature}
              onChange={(event) => setTemperature(Number(event.target.value))}
              className="w-full"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="max-tokens">Tokens</Label>
            <Input
              id="max-tokens"
              type="number"
              min="128"
              max="8000"
              step="128"
              value={maxTokens}
              onChange={(event) => setMaxTokens(Number(event.target.value))}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
