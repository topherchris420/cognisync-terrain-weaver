import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PageLoader } from "@/components/PageLoader";
import { ScrollToTop } from "@/components/ScrollToTop";
import { SensorOpticsProvider } from "@/lib/sensor-optics-context";
import { useIsMobile } from "@/hooks/use-mobile";
// Route-level code splitting: Analyze pulls in MapLibre GL (~800 kB) and
// Dashboard pulls in the feed UI — neither should weigh down the front page.
const Home = lazy(() => import("./pages/Home"));
const HalfStreetPage = lazy(() => import("./pages/HalfStreetPage"));
const DrainagePage = lazy(() => import("./pages/DrainagePage"));
const CityPage = lazy(() => import("./pages/CityPage"));
const SiteBriefPage = lazy(() => import("./pages/SiteBriefPage"));
const SitesPage = lazy(() => import("./pages/SitesPage"));
const Analyze = lazy(() => import("./pages/Analyze"));
const Tactical = lazy(() => import("./pages/Tactical"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Auth = lazy(() => import("./pages/Auth"));
const OAuthConsent = lazy(() => import("./pages/OAuthConsent"));
// Guided demonstrations: no MapLibre, small chunks, data fetched from /data/demos.
const DemosIndex = lazy(() => import("./pages/demos/DemosIndex"));
const ParkingLotDemo = lazy(() => import("./pages/demos/ParkingLotDemo"));
const ParkingFieldBriefPage = lazy(() => import("./pages/demos/ParkingFieldBriefPage"));
const VineyardDemo = lazy(() => import("./pages/demos/VineyardDemo"));
const RestorationDemo = lazy(() => import("./pages/demos/RestorationDemo"));
// Experimental: the 3D model (three.js) is fetched by the page only when it draws.
const FuturesPage = lazy(() => import("./pages/FuturesPage"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 2,
      refetchOnWindowFocus: false,
    },
  },
});

/**
 * The design system is dark-only; without an explicit theme, sonner follows the
 * OS and renders white toasts over the dark UI on light-mode machines. On a
 * phone the study's next-step button is pinned to the bottom of the screen, so
 * notifications drop from the top there instead of covering it.
 */
function Notifications() {
  const isMobile = useIsMobile();
  return <Sonner theme="dark" position={isMobile ? "top-center" : "bottom-center"} offset={isMobile ? 12 : 20} />;
}

/** The map lived at "/" until the front page took its place; shared map links still open the map. */
export function FrontDoor() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  return params.has("lat") && params.has("lng") ? <Navigate to={`/analyze${search}`} replace /> : <Home />;
}

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Notifications />
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <ScrollToTop />
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<FrontDoor />} />
              <Route path="/city" element={<CityPage />} />
              <Route path="/city/half-street" element={<HalfStreetPage />} />
              <Route path="/drainage" element={<DrainagePage />} />
              <Route path="/brief" element={<SiteBriefPage />} />
              <Route path="/sites" element={<SitesPage />} />
              <Route path="/sites/:id" element={<SitesPage />} />
              <Route path="/analyze" element={<SensorOpticsProvider><Analyze /></SensorOpticsProvider>} />
              <Route path="/tactical" element={<Tactical />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/demos" element={<DemosIndex />} />
              <Route path="/demos/parking-lot" element={<ParkingLotDemo />} />
              <Route path="/demos/parking-lot/brief" element={<ParkingFieldBriefPage />} />
              <Route path="/demos/vineyard" element={<VineyardDemo />} />
              <Route path="/demos/restoration" element={<RestorationDemo />} />
              <Route path="/futures" element={<FuturesPage />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
