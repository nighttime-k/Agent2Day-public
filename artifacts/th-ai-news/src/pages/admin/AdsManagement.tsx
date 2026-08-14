import { useState } from "react";
import {
  Megaphone,
  PlusCircle,
  Pencil,
  Trash2,
  ToggleLeft,
  ToggleRight,
  MousePointerClick,
  Eye,
  X,
  Search,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useListAds, type AdItem } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AdminModal } from "./AdminModal";

interface Props {
  authenticatedFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

interface AdForm {
  name: string;
  provider: string;
  placement: string;
  adType: NonNullable<AdItem["adType"]>;
  priority: string;
  adCode: string;
}

const EMPTY_FORM: AdForm = {
  name: "",
  provider: "custom",
  placement: "sidebar_top",
  adType: "banner",
  priority: "0",
  adCode: "",
};

const VISUAL_PLACEMENT_OPTIONS = [
  { value: "sidebar_top", label: "Sidebar Top" },
  { value: "sidebar_middle", label: "Sidebar Middle" },
  { value: "left_rail", label: "Left Rail" },
  { value: "left_rail_bottom", label: "Left Rail Bottom" },
  { value: "header", label: "Header" },
  { value: "in_article", label: "In Article" },
  { value: "article_side", label: "Article Side Rail" },
  { value: "footer", label: "Footer" },
];

const GLOBAL_PLACEMENT_OPTIONS = [
  { value: "sitewide_adsense_loader", label: "Sitewide AdSense Loader" },
  { value: "global_popunder", label: "Global Popunder" },
];

const PLACEMENT_OPTIONS = [...VISUAL_PLACEMENT_OPTIONS, ...GLOBAL_PLACEMENT_OPTIONS];

const AD_TYPE_OPTIONS: Array<{ value: NonNullable<AdItem["adType"]>; label: string }> = [
  { value: "banner", label: "Banner" },
  { value: "social_bar", label: "Social Bar" },
  { value: "popunder", label: "Popunder" },
  { value: "adsense_loader", label: "AdSense Loader" },
  { value: "custom", label: "Custom" },
];

const placementAliases: Record<string, string[]> = {
  header: ["top-banner", "top_banner"],
  sidebar_top: ["sidebar-ad", "sidebar_ad"],
  sidebar_middle: ["sidebar-ad", "sidebar_ad"],
  article_side: ["left_rail"],
};

const visualSlotTypes = new Set(["banner", "custom"]);

function splitPlacements(placement: string) {
  return placement
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function inferAdType(item: AdItem): NonNullable<AdItem["adType"]> {
  if (item.adType) return item.adType;

  const signature = `${item.name} ${item.provider} ${item.adCode ?? ""}`.toLowerCase();
  if (signature.includes("popunder")) return "popunder";
  if (signature.includes("socialbar") || signature.includes("social bar")) return "social_bar";
  if (signature.includes("adsbygoogle")) return "adsense_loader";
  if (signature.includes("atoptions") || signature.includes("highperformanceformat") || signature.includes("banner")) {
    return "banner";
  }

  return "custom";
}

function getPlacementMatchScore(adPlacement: string, slotPlacement: string): number {
  const placements = splitPlacements(adPlacement);
  if (placements.includes(slotPlacement)) return 2;

  const accepted = new Set([slotPlacement, ...(placementAliases[slotPlacement] ?? [])]);
  return placements.some((value) => accepted.has(value)) ? 1 : 0;
}

function getCreatedTime(item: AdItem): number {
  const time = item.createdAt ? new Date(item.createdAt).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
}

function getSlotWinner(items: AdItem[], slot: string): AdItem | null {
  const matches = items
    .filter((item) => item.isActive)
    .map((item) => ({
      item,
      adType: inferAdType(item),
      matchScore: getPlacementMatchScore(item.placement, slot),
    }))
    .filter(({ adType, matchScore }) => matchScore > 0 && visualSlotTypes.has(adType));

  if (matches.length === 0) return null;

  const bestMatchScore = Math.max(...matches.map((match) => match.matchScore));
  return matches
    .filter((match) => match.matchScore === bestMatchScore)
    .sort((a, b) => {
      const priorityDiff = (b.item.priority ?? 0) - (a.item.priority ?? 0);
      if (priorityDiff !== 0) return priorityDiff;
      return getCreatedTime(b.item) - getCreatedTime(a.item);
    })[0].item;
}

function getGlobalWinner(items: AdItem[], slot: string, adType: NonNullable<AdItem["adType"]>): AdItem | null {
  const matches = items
    .filter((item) => item.isActive && item.placement === slot && inferAdType(item) === adType)
    .sort((a, b) => {
      const priorityDiff = (b.priority ?? 0) - (a.priority ?? 0);
      if (priorityDiff !== 0) return priorityDiff;
      return getCreatedTime(b) - getCreatedTime(a);
    });

  return matches[0] ?? null;
}

export default function AdsManagement({ authenticatedFetch }: Props) {
  const queryClient = useQueryClient();
  const { data: ads = [], isLoading, error } = useListAds();

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AdForm>(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  function showToast(type: "success" | "error", msg: string) {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  }

  function openAdd() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  }

  function openEdit(item: AdItem) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      provider: item.provider,
      placement: item.placement,
      adType: inferAdType(item),
      priority: String(item.priority ?? 0),
      adCode: item.adCode ?? "",
    });
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        provider: form.provider.trim(),
        placement: form.placement.trim(),
        adType: form.adType,
        priority: Number(form.priority) || 0,
        adCode: form.adCode.trim() || undefined,
      };

      const url = editingId ? `/api/ads/${editingId}` : "/api/ads";
      const method = editingId ? "PATCH" : "POST";
      const resp = await authenticatedFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.error ?? `HTTP ${resp.status}`);
      }

      await queryClient.invalidateQueries({ queryKey: ["ads"] });
      showToast("success", editingId ? "อัปเดตโฆษณาสำเร็จ" : "เพิ่มโฆษณาสำเร็จ");
      closeForm();
    } catch (err: any) {
      showToast("error", err?.message ?? "เกิดข้อผิดพลาด");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("ยืนยันลบโฆษณานี้?")) return;
    setDeletingId(id);
    try {
      const resp = await authenticatedFetch(`/api/ads/${id}`, { method: "DELETE" });
      if (!resp.ok && resp.status !== 204) throw new Error(`HTTP ${resp.status}`);
      await queryClient.invalidateQueries({ queryKey: ["ads"] });
      showToast("success", "ลบโฆษณาสำเร็จ");
    } catch (err: any) {
      showToast("error", err?.message ?? "ลบไม่สำเร็จ");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleToggleActive(item: AdItem) {
    setTogglingId(item.id);
    try {
      const resp = await authenticatedFetch(`/api/ads/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      await queryClient.invalidateQueries({ queryKey: ["ads"] });
      showToast("success", item.isActive ? "ปิดใช้งานโฆษณาแล้ว" : "เปิดใช้งานโฆษณาแล้ว");
    } catch (err: any) {
      showToast("error", err?.message ?? "เกิดข้อผิดพลาด");
    } finally {
      setTogglingId(null);
    }
  }

  const filtered = ads.filter(
    (a) =>
      !search ||
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.provider.toLowerCase().includes(search.toLowerCase()) ||
      a.placement.toLowerCase().includes(search.toLowerCase()) ||
      inferAdType(a).toLowerCase().includes(search.toLowerCase())
  );

  const totalImpressions = ads.reduce((sum, a) => sum + (a.impressionCount ?? 0), 0);
  const totalClicks = ads.reduce((sum, a) => sum + (a.clickCount ?? 0), 0);
  const activeCount = ads.filter((a) => a.isActive).length;

  return (
    <div className="space-y-5">
      {/* Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-4 top-4 z-50 flex items-center gap-3 rounded-lg border bg-white px-4 py-3 text-sm font-medium shadow-sm ${
            toast.type === "success"
              ? "border-emerald-200 text-emerald-800"
              : "border-red-200 text-red-800"
          }`}
        >
          {toast.msg}
          <button onClick={() => setToast(null)} aria-label="ปิดข้อความแจ้งเตือน" className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-current opacity-70 hover:bg-slate-100 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25">
            <Megaphone className="h-4.5 w-4.5 text-slate-600" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">Ads Management</h2>
            <p className="text-xs text-slate-500">จัดการสล็อตโฆษณา สถิติการเข้าชม และ CTR</p>
          </div>
        </div>
        <Button
          onClick={openAdd}
          className="flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs text-white hover:bg-slate-800"
        >
          <PlusCircle className="h-3.5 w-3.5" />
          เพิ่มโฆษณา
        </Button>
      </div>

      {/* Stats Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="admin-card">
          <CardContent className="p-4">
            <div className="text-xs text-slate-500 mb-1">รายการทั้งหมด</div>
            <div className="text-2xl font-bold text-white">{ads.length}</div>
          </CardContent>
        </Card>
        <Card className="admin-card">
          <CardContent className="p-4">
            <div className="text-xs text-slate-500 mb-1">เปิดใช้งาน</div>
            <div className="text-2xl font-semibold text-emerald-700">{activeCount}</div>
          </CardContent>
        </Card>
        <Card className="admin-card">
          <CardContent className="p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
              <Eye className="h-3 w-3" /> การแสดงผล (Imp)
            </div>
            <div className="text-2xl font-bold text-blue-400">{totalImpressions.toLocaleString()}</div>
          </CardContent>
        </Card>
        <Card className="admin-card">
          <CardContent className="p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
              <MousePointerClick className="h-3 w-3" /> คลิกรวม
            </div>
            <div className="text-2xl font-semibold text-slate-900">{totalClicks.toLocaleString()}</div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500 pointer-events-none" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ค้นหาตามชื่อ, ผู้ให้บริการ หรือตำแหน่ง..."
          className="admin-input pl-9 text-sm"
        />
      </div>

      {/* Slot Preview */}
      <Card className="admin-card">
        <CardHeader className="px-4 py-3">
          <CardTitle className="text-xs font-semibold text-slate-300">Visual Slot Preview</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 px-4 pb-4 pt-0 sm:grid-cols-2 lg:grid-cols-4">
          {VISUAL_PLACEMENT_OPTIONS.map((slot) => {
            const winner = getSlotWinner(ads, slot.value);
            return (
              <div key={slot.value} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-mono text-[10px] text-emerald-300">{slot.value}</div>
                <div className="mt-1 truncate text-xs font-medium text-slate-200">
                  {winner ? winner.name : "ไม่มี active banner"}
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  {winner ? `${inferAdType(winner)} / priority ${winner.priority ?? 0}` : "ตรวจ placement หรือ type"}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card className="admin-card">
        <CardHeader className="px-4 py-3">
          <CardTitle className="text-xs font-semibold text-slate-300">Global Script Preview</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 px-4 pb-4 pt-0 sm:grid-cols-2">
          {[
            { slot: "sitewide_adsense_loader", type: "adsense_loader" as const },
            { slot: "global_popunder", type: "popunder" as const },
          ].map((entry) => {
            const winner = getGlobalWinner(ads, entry.slot, entry.type);
            return (
              <div key={entry.slot} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-mono text-[10px] text-emerald-300">{entry.slot}</div>
                <div className="mt-1 truncate text-xs font-medium text-slate-200">
                  {winner ? winner.name : "ยังไม่มี active script"}
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  {winner ? `${inferAdType(winner)} / priority ${winner.priority ?? 0}` : `ต้องใช้ type ${entry.type}`}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="admin-card border-slate-800/60">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-16 text-slate-500 text-sm">
              <div className="h-5 w-5 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin mr-3" />
              กำลังโหลด...
            </div>
          ) : error ? (
            <div className="py-12 text-center text-red-400 text-sm">โหลดข้อมูลไม่สำเร็จ</div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center">
              <Megaphone className="h-8 w-8 text-slate-700 mx-auto mb-3" />
              <p className="text-slate-500 text-sm">ยังไม่มีสล็อตโฆษณา</p>
              <Button
                onClick={openAdd}
                className="mt-4 text-xs px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl cursor-pointer"
              >
                เพิ่มรายการแรก
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {filtered.map((item) => {
                const isExpanded = expandedId === item.id;
                const ctr = item.impressionCount
                  ? ((item.clickCount ?? 0) / item.impressionCount) * 100
                  : 0;

                return (
                  <div key={item.id} className="group">
                    <div className="flex items-center gap-3 px-4 py-3 hover:bg-slate-800/30 transition-colors duration-150">
                      {/* Placement Badge */}
                      <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center">
                        <Megaphone className="h-3.5 w-3.5 text-emerald-400" />
                      </div>

                      {/* Name + Provider */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-white truncate">{item.name}</span>
                          {!item.isActive && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-400 font-medium shrink-0">
                              ปิดใช้งาน
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                          <span className="bg-slate-800 px-1.5 py-0.5 rounded font-mono text-[10px] text-slate-300">
                            {item.placement}
                          </span>
                          <span>•</span>
                          <span>{inferAdType(item)}</span>
                          <span>•</span>
                          <span>Priority: {item.priority ?? 0}</span>
                          <span>•</span>
                          <span>Provider: {item.provider}</span>
                        </div>
                      </div>

                      {/* Stats */}
                      <div className="hidden sm:flex items-center gap-6 text-xs text-slate-400 px-4">
                        <div className="flex flex-col items-end">
                          <span className="text-[10px] text-slate-500">Impressions</span>
                          <span className="font-semibold text-blue-300">
                            {(item.impressionCount ?? 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex flex-col items-end">
                          <span className="text-[10px] text-slate-500">Clicks</span>
                          <span className="font-semibold text-slate-700">
                            {(item.clickCount ?? 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex flex-col items-end min-w-[50px]">
                          <span className="text-[10px] text-slate-500">CTR</span>
                          <span className="font-semibold text-emerald-400">{ctr.toFixed(2)}%</span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          aria-label={`${isExpanded ? "ซ่อน" : "ดู"}โค้ดโฆษณา ${item.name}`}
                          aria-expanded={isExpanded}
                        >
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`} />
                        </button>
                        <button
                          onClick={() => handleToggleActive(item)}
                          disabled={togglingId === item.id}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-slate-100 disabled:opacity-40"
                          aria-label={`${item.isActive ? "ปิด" : "เปิด"}ใช้งาน ${item.name}`}
                        >
                          {item.isActive ? (
                            <ToggleRight className="h-4 w-4 text-emerald-700" />
                          ) : (
                            <ToggleLeft className="h-4 w-4 text-slate-500 hover:text-slate-300" />
                          )}
                        </button>
                        <button
                          onClick={() => openEdit(item)}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          aria-label={`แก้ไข ${item.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(item.id)}
                          disabled={deletingId === item.id}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-red-700 disabled:opacity-40"
                          aria-label={`ลบ ${item.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Expanded detail */}
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-1 bg-slate-900/40 border-t border-slate-800/40">
                        <div className="space-y-2 text-xs">
                          {item.adCode ? (
                            <div>
                              <span className="text-slate-500 block mb-1">Ad Code (HTML / Script Embed):</span>
                              <pre className="p-3 bg-slate-950 text-slate-300 rounded-lg overflow-x-auto font-mono text-[11px] border border-slate-800/55 max-h-40">
                                {item.adCode}
                              </pre>
                            </div>
                          ) : (
                            <div className="text-slate-500 italic">
                              ไม่มี ad code (ใช้การเรียกโฆษณาแบบแสดงผลมาตรฐาน)
                            </div>
                          )}
                          <div className="text-[10px] text-slate-600 flex justify-between items-center">
                            <span>ID: {item.id}</span>
                            {item.createdAt && (
                              <span>สร้างเมื่อ: {new Date(item.createdAt).toLocaleString("th-TH")}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Modal */}
      <AdminModal open={showForm} onClose={closeForm} title={editingId ? "แก้ไขสล็อตโฆษณา" : "เพิ่มโฆษณาใหม่"}>
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100">
                  <Megaphone className="h-3.5 w-3.5 text-slate-600" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingId ? "แก้ไขสล็อตโฆษณา" : "เพิ่มโฆษณาใหม่"}
                </h3>
              </div>
              <button
                onClick={closeForm}
                aria-label="ปิดหน้าต่างโฆษณา"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="space-y-4">
                <div>
                  <label htmlFor="ad-name" className="block text-xs font-medium text-slate-600 mb-1.5">
                    ชื่อโฆษณา <span className="text-red-400">*</span>
                  </label>
                  <Input
                    id="ad-name"
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="เช่น Google Ads Banner 1, Custom Banner"
                    className="admin-input text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ad-provider" className="block text-xs font-medium text-slate-600 mb-1.5">
                      ผู้ให้บริการ <span className="text-red-400">*</span>
                    </label>
                    <Input
                      id="ad-provider"
                      required
                      value={form.provider}
                      onChange={(e) => setForm((f) => ({ ...f, provider: e.target.value }))}
                      placeholder="เช่น adsense, custom"
                      className="admin-input text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="ad-placement" className="block text-xs font-medium text-slate-600 mb-1.5">
                      ตำแหน่งวางโฆษณา <span className="text-red-400">*</span>
                    </label>
                    <select
                      id="ad-placement"
                      required
                      value={form.placement}
                      onChange={(e) => setForm((f) => ({ ...f, placement: e.target.value }))}
                      className="admin-input h-9 w-full text-sm font-mono"
                    >
                      {PLACEMENT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label} ({option.value})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ad-type" className="block text-xs font-medium text-slate-600 mb-1.5">
                      ประเภทโฆษณา <span className="text-red-400">*</span>
                    </label>
                    <select
                      id="ad-type"
                      required
                      value={form.adType}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, adType: e.target.value as NonNullable<AdItem["adType"]> }))
                      }
                      className="admin-input h-9 w-full text-sm"
                    >
                      {AD_TYPE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="ad-priority" className="block text-xs font-medium text-slate-600 mb-1.5">
                      Priority
                    </label>
                    <Input
                      id="ad-priority"
                      type="number"
                      min={0}
                      max={1000}
                      value={form.priority}
                      onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                      className="admin-input text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="ad-code" className="block text-xs font-medium text-slate-600 mb-1.5">
                    โค้ดโฆษณา (Script / HTML Embed)
                  </label>
                  <textarea
                    id="ad-code"
                    rows={4}
                    value={form.adCode}
                    onChange={(e) => setForm((f) => ({ ...f, adCode: e.target.value }))}
                    placeholder={`<div id="ad-container"></div>\n<script src="https://example.com/ad.js"></script>`}
                    className="admin-input w-full rounded-lg border p-3 font-mono text-xs outline-none"
                  />
                  <p className="text-[10px] text-slate-600 mt-1">
                    ใส่ HTML, Script, หรือ Iframe จากผู้ให้บริการโฆษณา ถ้าใช้ script ภายนอกต้อง whitelist โดเมนใน CSP config ด้วย
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <Button
                  type="submit"
                  disabled={isSaving}
                  className="min-h-11 flex-1 rounded-lg bg-slate-900 text-sm text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {isSaving ? (
                    <span className="flex items-center gap-2">
                      <div className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                      กำลังบันทึก...
                    </span>
                  ) : editingId ? (
                    "บันทึกการแก้ไข"
                  ) : (
                    "เพิ่มโฆษณา"
                  )}
                </Button>
                <Button
                  type="button"
                  onClick={closeForm}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-5 text-sm text-slate-700 hover:bg-slate-50"
                >
                  ยกเลิก
                </Button>
              </div>
            </form>
      </AdminModal>
    </div>
  );
}
