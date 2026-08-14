import { useState } from "react";
import {
  Link2,
  PlusCircle,
  Pencil,
  Trash2,
  ToggleLeft,
  ToggleRight,
  MousePointerClick,
  ExternalLink,
  X,
  Search,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useListAffiliates, type AffiliateItem } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AdminModal } from "./AdminModal";

interface Props {
  authenticatedFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

interface AffiliateForm {
  name: string;
  url: string;
  logoUrl: string;
  description: string;
  keywords: string;
  commission: string;
}

const EMPTY_FORM: AffiliateForm = {
  name: "",
  url: "",
  logoUrl: "",
  description: "",
  keywords: "",
  commission: "",
};

export default function AffiliateManagement({ authenticatedFetch }: Props) {
  const queryClient = useQueryClient();
  const { data: affiliates = [], isLoading, error } = useListAffiliates();

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AffiliateForm>(EMPTY_FORM);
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

  function openEdit(item: AffiliateItem & { clickCount?: number }) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      url: item.url,
      logoUrl: item.logoUrl ?? "",
      description: item.description ?? "",
      keywords: (item.keywords ?? []).join(", "),
      commission: item.commission ?? "",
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
        url: form.url.trim(),
        logoUrl: form.logoUrl.trim() || undefined,
        description: form.description.trim() || undefined,
        keywords: form.keywords
          .split(",")
          .map((k) => k.trim())
          .filter(Boolean),
        commission: form.commission.trim() || undefined,
      };

      const url = editingId ? `/api/affiliates/${editingId}` : "/api/affiliates";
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

      await queryClient.invalidateQueries({ queryKey: ["affiliates"] });
      showToast("success", editingId ? "อัปเดต affiliate สำเร็จ" : "เพิ่ม affiliate สำเร็จ");
      closeForm();
    } catch (err: any) {
      showToast("error", err?.message ?? "เกิดข้อผิดพลาด");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("ยืนยันลบ affiliate นี้?")) return;
    setDeletingId(id);
    try {
      const resp = await authenticatedFetch(`/api/affiliates/${id}`, { method: "DELETE" });
      if (!resp.ok && resp.status !== 204) throw new Error(`HTTP ${resp.status}`);
      await queryClient.invalidateQueries({ queryKey: ["affiliates"] });
      showToast("success", "ลบ affiliate สำเร็จ");
    } catch (err: any) {
      showToast("error", err?.message ?? "ลบไม่สำเร็จ");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleToggleActive(item: AffiliateItem) {
    setTogglingId(item.id);
    try {
      const resp = await authenticatedFetch(`/api/affiliates/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      await queryClient.invalidateQueries({ queryKey: ["affiliates"] });
      showToast("success", item.isActive ? "ปิดใช้งานแล้ว" : "เปิดใช้งานแล้ว");
    } catch (err: any) {
      showToast("error", err?.message ?? "เกิดข้อผิดพลาด");
    } finally {
      setTogglingId(null);
    }
  }

  const filtered = affiliates.filter(
    (a) =>
      !search ||
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.url.toLowerCase().includes(search.toLowerCase())
  ) as (AffiliateItem & { clickCount?: number })[];

  const totalClicks = affiliates.reduce((sum: number, a: any) => sum + (a.clickCount ?? 0), 0);
  const activeCount = affiliates.filter((a) => a.isActive).length;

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
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
            <Link2 className="h-4.5 w-4.5 text-slate-600" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">Affiliate Management</h2>
            <p className="text-xs text-slate-500">จัดการ affiliate links และ tracking</p>
          </div>
        </div>
        <Button
          onClick={openAdd}
          className="flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs text-white hover:bg-slate-800"
        >
          <PlusCircle className="h-3.5 w-3.5" />
          เพิ่ม Affiliate
        </Button>
      </div>

      {/* Stats Bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="admin-card">
          <CardContent className="p-4">
            <div className="text-xs text-slate-500 mb-1">รายการทั้งหมด</div>
            <div className="text-2xl font-bold text-white">{affiliates.length}</div>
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
          placeholder="ค้นหา affiliate..."
          className="admin-input pl-9 text-sm"
        />
      </div>

      {/* Table */}
      <Card className="admin-card border-slate-800/60">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-16 text-slate-500 text-sm">
              <div className="mr-3 h-5 w-5 animate-spin rounded-full border-2 border-slate-500 border-t-transparent" />
              กำลังโหลด...
            </div>
          ) : error ? (
            <div className="py-12 text-center text-red-400 text-sm">โหลดข้อมูลไม่สำเร็จ</div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center">
              <Link2 className="h-8 w-8 text-slate-700 mx-auto mb-3" />
              <p className="text-slate-500 text-sm">ยังไม่มี affiliate items</p>
              <Button
                onClick={openAdd}
                className="mt-4 min-h-11 rounded-lg bg-slate-900 px-4 py-2 text-xs text-white hover:bg-slate-800"
              >
                เพิ่มรายการแรก
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {filtered.map((item) => {
                const isExpanded = expandedId === item.id;
                return (
                  <div key={item.id} className="group">
                    <div className="flex items-center gap-3 px-4 py-3 hover:bg-slate-800/30 transition-colors duration-150">
                      {/* Logo */}
                      <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center overflow-hidden">
                        {item.logoUrl ? (
                          <img src={item.logoUrl} alt={item.name} className="w-full h-full object-contain p-1" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5 text-slate-500" />
                        )}
                      </div>

                      {/* Name + URL */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-white truncate">{item.name}</span>
                          {!item.isActive && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-400 font-medium shrink-0">
                              ปิด
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <span className="text-[11px] text-slate-500 truncate max-w-[200px]">{item.url}</span>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={`เปิดลิงก์ ${item.name} ในแท็บใหม่`}
                            title="เปิดลิงก์"
                          >
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </div>

                      {/* Click count */}
                      <div className="flex items-center gap-1 text-xs text-slate-400 min-w-[60px] justify-end">
                        <MousePointerClick className="h-3 w-3 text-slate-500" />
                        <span className="font-medium text-slate-700">{(item.clickCount ?? 0).toLocaleString()}</span>
                      </div>

                      {/* Commission */}
                      {item.commission && (
                        <div className="hidden shrink-0 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800 sm:block">
                          {item.commission}
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          aria-label={`${isExpanded ? "ซ่อน" : "ดู"}รายละเอียด ${item.name}`}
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
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          {item.description && (
                            <div>
                              <span className="text-slate-500">คำอธิบาย:</span>
                              <p className="text-slate-300 mt-0.5">{item.description}</p>
                            </div>
                          )}
                          <div>
                            <span className="text-slate-500">Keywords ({(item.keywords ?? []).length}):</span>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {(item.keywords ?? []).length === 0 ? (
                                <span className="text-slate-600">ไม่มี keywords</span>
                              ) : (
                                (item.keywords ?? []).map((kw) => (
                                  <span
                                    key={kw}
                                    className="rounded bg-slate-100 px-2 py-0.5 text-[10px] text-slate-700"
                                  >
                                    {kw}
                                  </span>
                                ))
                              )}
                            </div>
                          </div>
                          <div>
                            <span className="text-slate-500">Redirect URL:</span>
                            <p className="text-slate-400 font-mono mt-0.5 break-all">
                              /api/affiliates/{item.id}/redirect
                            </p>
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
      <AdminModal open={showForm} onClose={closeForm} title={editingId ? "แก้ไข Affiliate" : "เพิ่ม Affiliate ใหม่"}>
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100">
                  <Link2 className="h-3.5 w-3.5 text-slate-600" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingId ? "แก้ไข Affiliate" : "เพิ่ม Affiliate ใหม่"}
                </h3>
              </div>
              <button
                onClick={closeForm}
                aria-label="ปิดหน้าต่าง Affiliate"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="affiliate-name" className="block text-xs font-medium text-slate-600 mb-1.5">
                    ชื่อ / แบรนด์ <span className="text-red-400">*</span>
                  </label>
                  <Input
                    id="affiliate-name"
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="เช่น Shopee, Lazada, Amazon"
                    className="admin-input text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="affiliate-url" className="block text-xs font-medium text-slate-600 mb-1.5">
                    Affiliate URL <span className="text-red-400">*</span>
                  </label>
                  <Input
                    id="affiliate-url"
                    required
                    type="url"
                    value={form.url}
                    onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
                    placeholder="https://s.shopee.co.th/xxxxx"
                    className="admin-input text-sm font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="affiliate-logo" className="block text-xs font-medium text-slate-600 mb-1.5">Logo URL (ไม่บังคับ)</label>
                  <Input
                    id="affiliate-logo"
                    type="url"
                    value={form.logoUrl}
                    onChange={(e) => setForm((f) => ({ ...f, logoUrl: e.target.value }))}
                    placeholder="https://..."
                    className="admin-input text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="affiliate-commission" className="block text-xs font-medium text-slate-600 mb-1.5">Commission (ไม่บังคับ)</label>
                  <Input
                    id="affiliate-commission"
                    value={form.commission}
                    onChange={(e) => setForm((f) => ({ ...f, commission: e.target.value }))}
                    placeholder="เช่น 5%, ฿50/order"
                    className="admin-input text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="affiliate-description" className="block text-xs font-medium text-slate-600 mb-1.5">คำอธิบาย (ไม่บังคับ)</label>
                  <Input
                    id="affiliate-description"
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="คำอธิบายสั้น ๆ สำหรับ widget"
                    className="admin-input text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="affiliate-keywords" className="block text-xs font-medium text-slate-600 mb-1.5">
                    Keywords (คั่นด้วย comma)
                  </label>
                  <Input
                    id="affiliate-keywords"
                    value={form.keywords}
                    onChange={(e) => setForm((f) => ({ ...f, keywords: e.target.value }))}
                    placeholder="nvidia, gpu, rtx, ชิป, การ์ดจอ"
                    className="admin-input text-sm"
                  />
                  <p className="text-[10px] text-slate-600 mt-1">
                    ใช้สำหรับ auto-match กับแท็กข่าว — เมื่อ tags ของข่าวตรงกับ keywords จะแสดง affiliate นี้ในหน้าอ่านข่าว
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
                    "เพิ่ม Affiliate"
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
