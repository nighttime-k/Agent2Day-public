import { useEffect, useMemo } from "react";
import { useLocation } from "wouter";
import { ScriptAdEmbed } from "./ScriptAdEmbed";
import { useAdsData, inferAdType, trackImpression, type AdSlot } from "./useAdsData";

const globalPlacements = new Set(["sitewide_adsense_loader", "global_popunder", "sitewide_script"]);
const globalAdTypes = new Set(["adsense_loader", "popunder"]);

function getCreatedTime(ad: AdSlot): number {
  const time = ad.createdAt ? new Date(ad.createdAt).getTime() : 0;
  return Number.isFinite(time) ? time : 0;
}

function sortByPriority(a: AdSlot, b: AdSlot): number {
  const priorityDiff = (b.priority ?? 0) - (a.priority ?? 0);
  if (priorityDiff !== 0) return priorityDiff;
  return getCreatedTime(b) - getCreatedTime(a);
}

function selectGlobalAds(ads: AdSlot[]): AdSlot[] {
  const eligible = ads
    .filter((ad) => ad.isActive && ad.adCode?.trim() && globalPlacements.has(ad.placement))
    .map((ad) => ({ ad, adType: inferAdType(ad) }))
    .filter(({ adType }) => globalAdTypes.has(adType));

  const adsenseLoader = eligible
    .filter(({ ad, adType }) => adType === "adsense_loader" && ad.placement === "sitewide_adsense_loader")
    .map(({ ad }) => ad)
    .sort(sortByPriority)[0];
  const popunder = eligible
    .filter(({ ad, adType }) => adType === "popunder" && ad.placement === "global_popunder")
    .map(({ ad }) => ad)
    .sort(sortByPriority)[0];

  return [adsenseLoader, popunder].filter(Boolean) as AdSlot[];
}

export function GlobalAdScripts() {
  const { ads, isLoading } = useAdsData();
  const [location] = useLocation();
  const isAdminRoute = window.location.pathname === "/admin" || window.location.pathname.startsWith("/admin/");

  const globalAds = useMemo(() => (isLoading ? [] : selectGlobalAds(ads)), [ads, isLoading]);

  useEffect(() => {
    if (typeof window !== "undefined" && (window as any).ezstandalone) {
      const ez = (window as any).ezstandalone;
      ez.cmd = ez.cmd || [];
      ez.cmd.push(() => {
        try {
          // Clean up placeholders on previous page
          ez.destroyAll();
          // Notify Ezoic of pageview change and refresh global slots (anchor/video)
          ez.showAds();
        } catch (e) {
          console.error("Ezoic route change cleanup error:", e);
        }
      });

      return () => {
        ez.cmd.push(() => {
          try {
            ez.destroyAll();
          } catch (e) {
            console.error("Ezoic cleanup error:", e);
          }
        });
      };
    }
  }, [location]);

  useEffect(() => {
    for (const ad of globalAds) {
      trackImpression(ad.id);
    }
  }, [globalAds]);

  // Defense in depth: ad scripts, especially popunders, must never execute in the editorial workspace.
  if (isAdminRoute || globalAds.length === 0) return null;

  return (
    <div className="max-w-full overflow-x-hidden" aria-hidden="true">
      {globalAds.map((ad) => (
        <ScriptAdEmbed key={ad.id} adCode={ad.adCode ?? ""} className="" executionContext="document" />
      ))}
    </div>
  );
}
