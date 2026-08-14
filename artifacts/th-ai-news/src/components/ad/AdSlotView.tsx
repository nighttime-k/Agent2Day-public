import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ScriptAdEmbed } from "./ScriptAdEmbed";
import { useAdsData, selectAdForSlot, trackImpression, trackClick, type AdSlot } from "./useAdsData";

interface AdSlotViewProps {
  placement: string;
  className?: string;
}

interface EzoicSlotConfig {
  location: string;
  sizes?: string;
  desktop_sizes?: string;
  mobile_sizes?: string;
  tablet_sizes?: string;
}

function getEzoicConfig(placement: string): EzoicSlotConfig {
  switch (placement) {
    case "header":
      return {
        location: "top_of_page",
        desktop_sizes: "728x90,970x90,970x250",
        mobile_sizes: "320x50,300x250",
        tablet_sizes: "728x90",
        sizes: "320x50,300x250,728x90,970x90,970x250",
      };
    case "left_rail":
    case "article_side":
      return {
        location: "sidebar",
        desktop_sizes: "300x250,300x600,160x600",
        mobile_sizes: "300x250",
        tablet_sizes: "300x250",
        sizes: "300x250,300x600,160x600",
      };
    case "sidebar_top":
      return {
        location: "sidebar",
        desktop_sizes: "300x250,300x600,160x600",
        mobile_sizes: "300x250",
        tablet_sizes: "300x250",
        sizes: "300x250,300x600,160x600",
      };
    case "sidebar_middle":
      return {
        location: "sidebar_middle",
        desktop_sizes: "300x250,300x600",
        mobile_sizes: "300x250",
        tablet_sizes: "300x250",
        sizes: "300x250,300x600",
      };
    case "in_article":
      return {
        location: "mid_content",
        desktop_sizes: "336x280,300x250,728x90",
        mobile_sizes: "300x250,336x280",
        tablet_sizes: "728x90,300x250",
        sizes: "300x250,336x280,728x90",
      };
    case "footer":
      return {
        location: "bottom_of_page",
        desktop_sizes: "728x90,970x90",
        mobile_sizes: "320x50,300x250",
        tablet_sizes: "728x90",
        sizes: "320x50,300x250,728x90,970x90",
      };
    default:
      return {
        location: placement,
        sizes: "300x250",
      };
  }
}

let showAdsTimeout: any = null;
function triggerEzoicShow() {
  if (typeof window !== "undefined" && (window as any).ezstandalone) {
    if (showAdsTimeout) clearTimeout(showAdsTimeout);
    showAdsTimeout = setTimeout(() => {
      const ez = (window as any).ezstandalone;
      ez.cmd = ez.cmd || [];
      ez.cmd.push(() => {
        try {
          ez.showAds(".ezoicad");
        } catch (e) {
          console.error("Ezoic showAds error:", e);
        }
      });
    }, 50);
  }
}

function getAdDimensions(adCode: string): { width?: number; height?: number } {
  const width = adCode.match(/['"]width['"]\s*:\s*(\d+)/i)?.[1];
  const height = adCode.match(/['"]height['"]\s*:\s*(\d+)/i)?.[1];

  return {
    width: width ? Number(width) : undefined,
    height: height ? Number(height) : undefined,
  };
}

export function AdSlotView({ placement, className = "" }: AdSlotViewProps) {
  const { ads, isLoading } = useAdsData();
  const [ad, setAd] = useState<AdSlot | null>(null);
  const [useEzoic, setUseEzoic] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && (window as any).ezstandalone) {
      setUseEzoic(true);
    }
  }, []);

  useEffect(() => {
    if (useEzoic) {
      triggerEzoicShow();
    }
  }, [useEzoic, placement]);

  useEffect(() => {
    if (useEzoic || isLoading) return;
    const selectedAd = selectAdForSlot(ads, placement);
    if (selectedAd) {
      setAd(selectedAd);
      trackImpression(selectedAd.id);
    }
  }, [ads, isLoading, placement, useEzoic]);

  const handleAdClick = () => {
    if (ad) {
      trackClick(ad.id);
    }
  };

  if (useEzoic) {
    const config = getEzoicConfig(placement);
    return (
      <div
        className={`w-full max-w-full overflow-hidden ${className}`}
        role="complementary"
        aria-label={`โฆษณา: Ezoic ${placement}`}
      >
        <div className="mb-1.5 flex items-center justify-between gap-3 text-[10px] font-medium text-muted-foreground">
          <span>สนับสนุนโดย Ezoic</span>
          <Badge variant="outline" className="h-4 bg-transparent px-1 py-0 text-[9px] text-muted-foreground">
            โฆษณา
          </Badge>
        </div>
        <div className="flex w-full justify-center overflow-hidden">
          <div
            className="ezoicad"
            data-location={config.location}
            data-sizes={config.sizes}
            data-desktop_sizes={config.desktop_sizes}
            data-mobile_sizes={config.mobile_sizes}
            data-tablet_sizes={config.tablet_sizes}
          />
        </div>
      </div>
    );
  }

  if (!ad) {
    return null;
  }

  if (ad.adCode?.trim()) {
    const dimensions = getAdDimensions(ad.adCode);
    return (
      <div
        className={`w-full max-w-full overflow-hidden ${className}`}
        role="complementary"
        aria-label={`โฆษณา: ${ad.name}`}
        data-ad-slot-kind="script"
      >
        <div className="mb-1.5 flex items-center justify-between gap-3 text-[10px] font-medium text-muted-foreground">
          <span>สนับสนุนโดย {ad.provider || "ผู้สนับสนุน"}</span>
          <Badge variant="outline" className="h-4 bg-transparent px-1 py-0 text-[9px] text-muted-foreground">
            โฆษณา
          </Badge>
        </div>
        <div
          className="flex w-full justify-center overflow-hidden"
          onClickCapture={handleAdClick}
          style={{
            minHeight: dimensions.height,
            maxWidth: "100%",
            overflowX: "hidden",
          }}
        >
          <ScriptAdEmbed adCode={ad.adCode} width={dimensions.width} height={dimensions.height} />
        </div>
      </div>
    );
  }

  // No adCode — render a label-only commercial unit without a broken CTA.
  // Commercial content is clearly labeled but doesn't interrupt editorial hierarchy.
  const hasTargetUrl = Boolean((ad as any).targetUrl);

  return (
    <div
      className={`overflow-hidden rounded-md border bg-card transition-colors hover:border-primary/30 ${className}`}
      role="complementary"
      aria-label={`โฆษณา: ${ad.name}`}
    >
      <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-1.5">
        <span className="text-[10px] font-medium text-muted-foreground">
          สนับสนุนโดย {ad.provider || "ผู้สนับสนุน"}
        </span>
        <Badge variant="outline" className="h-4 bg-transparent px-1 py-0 text-[9px] text-muted-foreground">
          โฆษณา
        </Badge>
      </div>
      <div className="flex items-center justify-between gap-4 p-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{ad.name}</p>
          {/* Only show action hint when there is somewhere to go */}
          {hasTargetUrl && (
            <p className="mt-0.5 text-xs text-muted-foreground">คลิกเพื่อดูรายละเอียด</p>
          )}
        </div>
        {/* CTA: only render when a real destination exists.
            Audit fix: min-h-[44px] touch target on the anchor. */}
        {hasTargetUrl && (
          <a
            href={(ad as any).targetUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            onClick={handleAdClick}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-md bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            ดูรายละเอียด
          </a>
        )}
      </div>
    </div>
  );
}
