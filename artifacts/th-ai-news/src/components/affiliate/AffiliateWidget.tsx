import { useListAffiliates } from "@workspace/api-client-react";
import { ExternalLink, ShoppingBag, Tag } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface AffiliateLink {
  id: string;
  name: string;
  url: string;
  logoUrl?: string | null;
  description?: string | null;
}

interface AffiliateWidgetProps {
  article?: {
    title?: string;
    summary?: string;
    content?: string;
    categoryName?: string;
    /** Matched affiliate links returned from the article detail API (Phase 2) */
    affiliateLinks?: AffiliateLink[];
  };
}

export function AffiliateWidget({ article }: AffiliateWidgetProps) {
  const { data: affiliates } = useListAffiliates();

  // If the article already carries server-matched affiliate links (from Phase 2 backend),
  // prefer those. Otherwise fall back to client-side keyword matching.
  const serverLinks: AffiliateLink[] | undefined = article?.affiliateLinks;

  const handleAffiliateClick = (id: string) => {
    // Fire-and-forget click tracking (best-effort)
    fetch(`/api/affiliates/${id}/click`, { method: "POST" }).catch((err) =>
      console.warn("Could not log affiliate click", err)
    );
  };

  // ── Server-matched path ─────────────────────────────────────────
  if (serverLinks && serverLinks.length > 0) {
    const items = serverLinks.slice(0, 4);
    return (
      <WidgetShell hasArticle={!!article} label="สินค้าและบริการแนะนำ">
        {items.map((item) => (
          <AffiliateCard
            key={item.id}
            id={item.id}
            name={item.name}
            url={item.url}           // already /api/affiliates/:id/redirect from backend
            logoUrl={item.logoUrl ?? undefined}
            description={item.description ?? undefined}
            isMatched
            onClickTrack={handleAffiliateClick}
          />
        ))}
      </WidgetShell>
    );
  }

  // ── Client-side fallback path (no affiliateLinks on article, or no article) ──
  if (!affiliates || affiliates.length === 0) return null;
  const activeAffiliates = affiliates.filter((item: any) => item.isActive);
  if (activeAffiliates.length === 0) return null;

  let displayedAffiliates: any[] = activeAffiliates;

  if (article) {
    const textToMatch = `${article.title ?? ""} ${article.summary ?? ""} ${article.content ?? ""} ${article.categoryName ?? ""}`.toLowerCase();

    const scored = activeAffiliates.map((item: any) => {
      let score = 0;
      (item.keywords ?? []).forEach((kw: string) => {
        if (kw && textToMatch.includes(kw.toLowerCase())) score += 10;
      });
      if (article.categoryName) {
        const cat = article.categoryName.toLowerCase();
        if (item.name.toLowerCase().includes(cat) || item.description?.toLowerCase().includes(cat)) score += 5;
      }
      return { item, score };
    });
    scored.sort((a: any, b: any) => b.score - a.score);
    displayedAffiliates = scored.map((r: any) => ({ ...r.item, _matchScore: r.score }));
  }

  const items = displayedAffiliates.slice(0, 4);

  return (
    <WidgetShell hasArticle={!!article} label="สินค้าและบริการแนะนำ">
      {items.map((item: any) => (
        <AffiliateCard
          key={item.id}
          id={item.id}
          name={item.name}
          url={`/api/affiliates/${item.id}/redirect`}
          logoUrl={item.logoUrl}
          description={item.description}
          isMatched={(item._matchScore ?? 0) > 0}
          onClickTrack={handleAffiliateClick}
        />
      ))}
    </WidgetShell>
  );
}

// ── Sub-components ───────────────────────────────────────────────

function WidgetShell({
  children,
  hasArticle,
  label,
}: {
  children: React.ReactNode;
  hasArticle: boolean;
  label: string;
}) {
  return (
    <section className="max-w-full overflow-hidden rounded-xl border border-border/60 bg-card">
      <div className="border-b bg-muted/40 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-muted-foreground" />
            <h3 className="min-w-0 text-sm font-bold">{label}</h3>
          </div>
          <Badge variant="outline" className="shrink-0 bg-transparent text-[10px] text-muted-foreground">
            ลิงก์พันธมิตร
          </Badge>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {hasArticle ? "ลิงก์สนับสนุนที่เกี่ยวข้องกับเนื้อหา" : "ลิงก์สนับสนุนจากพันธมิตร"}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:grid-cols-1">{children}</div>
    </section>
  );
}

function AffiliateCard({
  id,
  name,
  url,
  logoUrl,
  description,
  isMatched,
  onClickTrack,
}: {
  id: string;
  name: string;
  url: string;
  logoUrl?: string;
  description?: string;
  isMatched?: boolean;
  onClickTrack: (id: string) => void;
}) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow sponsored"
      onClick={() => onClickTrack(id)}
      className="group block rounded-lg focus-visible:outline-none"
    >
      <Card className="border bg-card shadow-none transition-colors group-hover:border-primary/35 group-hover:bg-accent/35">
        <CardContent className="flex gap-3 p-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
            {logoUrl ? (
              <img src={logoUrl} alt={name} className="h-full w-full object-cover" loading="lazy" />
            ) : (
              <Tag className="h-5 w-5 text-muted-foreground" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-1.5">
              <h4 className="line-clamp-1 text-sm font-semibold transition-colors group-hover:text-primary">
                {name}
              </h4>
              <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
            {description && (
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{description}</p>
            )}
            {isMatched && (
              <Badge className="mt-2 bg-primary/10 text-[10px] text-primary hover:bg-primary/10">
                เกี่ยวข้องกับข่าวนี้
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>
    </a>
  );
}
