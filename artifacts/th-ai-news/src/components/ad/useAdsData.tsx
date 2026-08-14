import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

// ------------------------------------------------------------------
// Shared ad types & selection utilities
// ------------------------------------------------------------------

export interface AdSlot {
  id: string;
  name: string;
  provider: string;
  placement: string;
  adType?: "banner" | "social_bar" | "popunder" | "adsense_loader" | "custom";
  priority?: number;
  adCode?: string;
  isActive: boolean;
  createdAt?: string;
}

export const placementAliases: Record<string, string[]> = {
  header: ["top-banner", "top_banner"],
  sidebar_top: ["sidebar-ad", "sidebar_ad"],
  sidebar_middle: ["sidebar-ad", "sidebar_ad"],
  article_side: ["left_rail"],
};

export const visualSlotTypes = new Set(["banner", "custom"]);

export function getAdPlacements(adPlacement: string): string[] {
  return adPlacement
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

export function inferAdType(ad: AdSlot): NonNullable<AdSlot["adType"]> {
  if (ad.adType) return ad.adType;

  const signature = `${ad.name} ${ad.provider} ${ad.adCode ?? ""}`.toLowerCase();
  if (signature.includes("popunder")) return "popunder";
  if (signature.includes("socialbar") || signature.includes("social bar")) return "social_bar";
  if (signature.includes("adsbygoogle")) return "adsense_loader";
  if (
    signature.includes("atoptions") ||
    signature.includes("highperformanceformat") ||
    signature.includes("banner")
  ) {
    return "banner";
  }

  return "custom";
}

export function getPlacementMatchScore(adPlacement: string, slotPlacement: string): number {
  const adPlacements = getAdPlacements(adPlacement);
  if (adPlacements.includes(slotPlacement)) return 2;

  const acceptedPlacements = new Set([slotPlacement, ...(placementAliases[slotPlacement] ?? [])]);
  return adPlacements.some((value) => acceptedPlacements.has(value)) ? 1 : 0;
}

export function getCreatedTime(ad: AdSlot): number {
  const time = ad.createdAt ? new Date(ad.createdAt).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
}

export function selectAdForSlot(ads: AdSlot[], slotPlacement: string): AdSlot | null {
  const matches = ads
    .filter((ad) => ad.isActive)
    .map((ad) => ({
      ad,
      adType: inferAdType(ad),
      matchScore: getPlacementMatchScore(ad.placement, slotPlacement),
    }))
    .filter(({ adType, matchScore }) => matchScore > 0 && visualSlotTypes.has(adType));

  if (matches.length === 0) return null;

  const bestMatchScore = Math.max(...matches.map((match) => match.matchScore));
  return matches
    .filter((match) => match.matchScore === bestMatchScore)
    .sort((a, b) => {
      const priorityDiff = (b.ad.priority ?? 0) - (a.ad.priority ?? 0);
      if (priorityDiff !== 0) return priorityDiff;
      return getCreatedTime(b.ad) - getCreatedTime(a.ad);
    })[0].ad;
}

// ------------------------------------------------------------------
// Impression dedup — tracks which ad IDs have been recorded this session
// ------------------------------------------------------------------

const trackedImpressions = new Set<string>();

export function trackImpression(adId: string): void {
  if (trackedImpressions.has(adId)) return;
  trackedImpressions.add(adId);
  fetch(`/api/ads/${adId}/impression`, { method: "POST" }).catch(() => {});
}

export function trackClick(adId: string): void {
  fetch(`/api/ads/${adId}/click`, { method: "POST" }).catch(() => {});
}

// ------------------------------------------------------------------
// Context — single fetch shared across all AdSlotView / GlobalAdScripts
// ------------------------------------------------------------------

interface AdsDataContextValue {
  ads: AdSlot[];
  isLoading: boolean;
}

const AdsDataContext = createContext<AdsDataContextValue>({ ads: [], isLoading: true });

export function AdsDataProvider({ children }: { children: ReactNode }) {
  const [ads, setAds] = useState<AdSlot[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/ads")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setAds(data);
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  return <AdsDataContext.Provider value={{ ads, isLoading }}>{children}</AdsDataContext.Provider>;
}

export function useAdsData(): AdsDataContextValue {
  return useContext(AdsDataContext);
}
