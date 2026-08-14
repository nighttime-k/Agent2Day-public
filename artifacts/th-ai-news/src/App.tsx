import { lazy, Suspense, type ReactNode } from "react";
import { Route, Switch, useLocation } from "wouter";
import { Toaster } from "@/components/ui/toast"; // Standard toaster UI
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { GlobalAdScripts } from "@/components/ad/GlobalAdScripts";
import { AdsDataProvider } from "@/components/ad/useAdsData";

const Home = lazy(() => import("./pages/Home"));
const ArticleDetail = lazy(() => import("./pages/ArticleDetail"));
const DeepDiveList = lazy(() => import("./pages/DeepDiveList"));
const DeepDiveReader = lazy(() => import("./pages/DeepDiveReader"));
const AdminLayout = lazy(() => import("./pages/admin/AdminLayout"));

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground" role="status">
      กำลังโหลด…
    </div>
  );
}

function PublicAds({ children }: { children: ReactNode }) {
  return (
    <AdsDataProvider>
      {children}
      <GlobalAdScripts />
    </AdsDataProvider>
  );
}

export default function App() {
  const [location] = useLocation();
  const isAdminRoute = location === "/admin" || location.startsWith("/admin/");

  const routes = (
    <Suspense fallback={<RouteFallback />}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/admin" component={AdminLayout} />
        <Route path="/admin/:section" component={AdminLayout} />
        <Route path="/deep-dive" component={DeepDiveList} />
        <Route path="/deep-dive/:slug" component={DeepDiveReader} />
        <Route path="/article/:id" component={ArticleDetail} />
        <Route>
          <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
            404 | Page Not Found
          </div>
        </Route>
      </Switch>
    </Suspense>
  );

  return (
    <div className="min-h-screen w-full">
      {isAdminRoute ? routes : <PublicAds>{routes}</PublicAds>}
        <Toaster />
        <SonnerToaster />
    </div>
  );
}
export function ToasterComponent() {
  return <Toaster />;
}
