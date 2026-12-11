import { validateLandCover } from "../../supabase/functions/_shared/land-cover";
import { computeAbsorptionScore, classifyFloodRisk } from "@/lib/absorption";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { AppNav } from "@/components/AppNav";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { MapView, type MapViewHandle } from "@/components/MapView";
import { AbsorptionScoreGauge } from "@/components/AbsorptionScoreGauge";
import { LocationSearch } from "@/components/LocationSearch";
import { AnalyzingState } from "@/components/AnalyzingState";
import { FlowLayer } from "@/components/FlowLayer";
import { FloodVolumeLayer } from "@/components/FloodVolumeLayer";
import { RiskHeatmap } from "@/components/RiskHeatmap";
import { LandCoverBreakdown } from "@/components/LandCoverBreakdown";
import { BaselineComparison } from "@/components/BaselineComparison";
import { Historical1609Panel } from "@/components/historical/Historical1609Panel";
import { useWelikia1609 } from "@/hooks/useWelikia1609";
import { EraRasterLayer } from "@/components/historical/EraRasterLayer";
import { EraTimeline } from "@/components/historical/EraTimeline";
import { EraCompare } from "@/components/historical/EraCompare";
import { getEra, isPastEra } from "@/lib/historical/eras";
import type { ImageryStatus } from "@/lib/historical/era-imagery";
import { RecommendationsList } from "@/components/RecommendationsList";
import { StormComparison } from "@/components/StormComparison";
import { EvidencePanel } from "@/components/analyze/EvidencePanel";
import { PlanningEnvelope } from "@/components/analyze/PlanningEnvelope";
import { HowDoWeKnow } from "@/components/analyze/HowDoWeKnow";
import { UrbanSubstratePanel } from "@/components/analyze/UrbanSubstratePanel";
import { SubstrateLayer } from "@/components/analyze/SubstrateLayer";
import { DifferenceLayer } from "@/components/analyze/DifferenceLayer";
import { WhereTheWaterMoved } from "@/components/analyze/WhereTheWaterMoved";
import { ReplayReadout } from "@/components/analyze/ReplayReadout";
import { SheetGrip } from "@/components/analyze/SheetGrip";
import { isSheetViewport } from "@/lib/viewport";
import { useUrbanSubstrate } from "@/hooks/useUrbanSubstrate";
import { substrateRunKey, type SubstrateEvidence } from "@/lib/urban-substrate/identity";
import { substrateEvidence } from "@/lib/urban-substrate/evidence";
import { publishedSubstrateBaseUrl } from "@/lib/urban-substrate/loader";
import { ROUTED_ZONES_CAVEAT } from "@/lib/evidence/ledger";
import { controlledComparison } from "@/lib/counterfactual/controlled";
import { hasCells, spatialDifference } from "@/lib/counterfactual/difference";
import { sketchAlongFlowPaths } from "@/lib/counterfactual/flow-sketch";
import { FlowSketchOffer } from "@/components/analyze/FlowSketchOffer";
import { SheetSummary } from "@/components/analyze/SheetSummary";
import { ExperimentImportError, importExperiment, readFileText, type ImportedStudy } from "@/lib/experiment-import";
import { ScenarioStudio } from "@/components/ScenarioStudio";
import { CompareRealities } from "@/components/catalyst/CompareRealities";
import { solveForTarget, projectFuture, DEFAULT_TARGET_SCORE } from "@/lib/catalyst";
import type { FutureState } from "@/lib/catalyst";
import type { Scenario, InterventionKey, ScenarioExport } from "@/lib/scenario";
import {
  DEFAULT_ASSUMPTIONS,
  EMPTY_SCENARIO,
  INTERVENTIONS,
  INTERVENTION_COLORS,
  INTERVENTION_ORDER,
  assessScenario,
  formatCompactUSD,
} from "@/lib/scenario";
import { MapEditor, type MapEditorHandle } from "@/components/MapEditor";
import { riskLabel } from "@/lib/absorption";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Loader2,
  Play,
  Droplets,
  Paintbrush,
  Link2,
  FileText,
  FileSpreadsheet,
  FileJson,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  ArrowRight,
  ShieldCheck,
  Compass,
  Mountain,
  Check,
  Undo2,
  Lock,
} from "lucide-react";
import { usePageTitle } from "@/hooks/use-page-title";
import { useWorkflow } from "@/hooks/useWorkflow";
import { supabase } from "@/integrations/supabase/client";
import type { Map as MLMap } from "maplibre-gl";
import type { AnalysisRecord } from "@/lib/types";
import { PRESETS, type GeocodeResult } from "@/lib/geocode";
import type { SimulationResponse } from "@/lib/simulation-types";
import {
  bboxAreaKm2,
  parseBBox,
  recordAreaM2,
  analysesToCSV,
  analysesToGeoJSON,
  downloadTextFile,
  exportFilename,
  type BBox,
} from "@/lib/geo";
import { boundsToSimBBox, estimateRunoffVolumeM3 } from "@/lib/simulation";
import { buildExperimentExport } from "@/lib/experiment-export";
import { mapViewUrl, readMapView } from "@/lib/map-view-link";
import { toast } from "sonner";
import { TacticalHUD } from "@/components/tactical/TacticalHUD";
import { CommandPalette } from "@/components/tactical/CommandPalette";
import { StormRain } from "@/components/analyze/StormRain";
import { MapKey } from "@/components/analyze/MapKey";
import { EXAMPLE_ANALYSIS } from "@/lib/example-analysis";
import "@/styles/atlas.css";
import { AnalysisLaunchPanel } from "@/components/analyze/AnalysisLaunchPanel";
import { StudyGuide, type StudyTab } from "@/components/analyze/StudyGuide";
import { StudyActionBar } from "@/components/analyze/StudyActionBar";
import { ComparisonReading, GroundReading, StormReading } from "@/components/analyze/StudyReading";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import type { StormDefinition, RealitySurface } from "@/lib/counterfactual/types";
import type { SimulationRequestV2 } from "@/lib/simulation-types";
import { stableHash } from "@/lib/counterfactual/hashing";
import {
  createStormSeal,
  checkStormDeterminism,
  type StormSeal,
  type DeterminismReport,
} from "@/lib/storm-identity";
import { StormTelemetryReadout } from "@/components/studio/StormTelemetryReadout";
import { WaterBalanceMeter } from "@/components/studio/WaterBalanceMeter";
import { buildRealitySurface } from "@/lib/counterfactual/modifiers";
import { requiredEligibilityLayer } from "@/lib/counterfactual/eligibility";
import {
  LOCAL_GRID,
  cachedElevation,
  rememberElevation,
  runLocalStorm,
  type SimExtent,
} from "@/lib/hydrology";
import {
  fetchRealStorms,
  type RealStormEvent,
} from "@/lib/hydrology/real-storms";
import { fetchDrainageGrid } from "@/lib/hydrology/drainage";
import type { InterventionFeature } from "@/lib/counterfactual/types";

const StormHydrograph = lazy(() =>
  import("@/components/studio/StormHydrograph").then((module) => ({ default: module.StormHydrograph }))
);

const STORM_RAINFALL_MM = 50;
const STORM_RESOLUTION = "medium" as const;

const RELIEF_PRESETS: ReadonlyArray<{ label: string; value: number | null; title: string }> = [
  { label: "Auto", value: null, title: "Scale relief to the ground in view" },
  { label: "1×", value: 1, title: "Show relief at true scale" },
  { label: "3×", value: 3, title: "Stretch relief 3× vertically" },
  { label: "6×", value: 6, title: "Stretch relief 6× vertically" },
];

const SURFACE_PROVENANCE = [
  {
    sourceId: "mannahatta-land-cover",
    title: "Classified satellite land cover",
    agency: "Mannahatta",
    url: "https://github.com/topherchris420/cognisync-terrain-weaver",
    accessedAt: "2026-09-21T00:00:00.000Z",
    confidence: "medium" as const,
    status: "derived" as const,
    caveats: [
      "Unmodified cells use the composite Rational Method runoff coefficient for the classified mix.",
      "Drawn interventions raise retention only on overlaying grid cells.",
    ],
  },
];


/**
 * This page loads no mapped footprints, so tools whose shapes must land on
 * them would reject every drawing. Say so on the tool instead.
 */
const UNAVAILABLE_TOOLS: Partial<Record<InterventionKey, string>> = Object.fromEntries(
  INTERVENTION_ORDER.flatMap((key) => {
    const layer = requiredEligibilityLayer(key);
    return layer
      ? [[key, `Needs mapped ${layer === "buildings" ? "building footprints" : "pavement"}, which aren't loaded for this place yet.`]]
      : [];
  })
);

export function buildStormDefinition(
  rainfallDepthMm: number,
  resolution: "low" | "medium" | "high",
  realStorm?: RealStormEvent | null,
  includeDrainage = false
): StormDefinition {
  const definition = realStorm
    ? {
        rainfallDepthMm: realStorm.totalDepthMm,
        durationMinutes: realStorm.durationMinutes,
        distribution: "observed" as const,
        resolution,
        includeDrainage,
        source: "observed" as const,
        eventLabel: realStorm.label,
        eventStart: realStorm.start,
        hyetograph: realStorm.hyetograph,
      }
    : {
        rainfallDepthMm,
        durationMinutes: 60,
        distribution: "uniform" as const,
        resolution,
        includeDrainage,
        source: "design" as const,
      };
  const hash = stableHash(definition);
  return {
    id: `storm:${hash}`,
    ...definition,
    hash,
  };
}

export function buildRealitySimulationRequest(
  bbox: SimulationRequestV2["bbox"],
  storm: StormDefinition,
  surface: RealitySurface,
  expectedElevationHash?: string
): SimulationRequestV2 {
  if (storm.distribution !== "uniform" || storm.includeDrainage !== false) {
    throw new Error("V2 simulation requests require a uniform storm without drainage.");
  }
  return {
    bbox,
    storm: storm as SimulationRequestV2["storm"],
    surface: {
      id: surface.id,
      surfaceHash: surface.surfaceHash,
      baselineLayerHash: surface.baselineLayerHash,
      modifiers: surface.modifiers,
      provenance: surface.provenance,
    },
    ...(expectedElevationHash ? { expectedElevationHash } : {}),
  };
}

export default function Analyze() {
  usePageTitle("Analyze");
  const mapRef = useRef<MapViewHandle>(null);
  const editorRef = useRef<MapEditorHandle>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialView = useMemo(
    () => readMapView(searchParams),
    [searchParams]
  );

  const [name, setName] = useState("Lower Manhattan Watershed");
  const [viewportArea, setViewportArea] = useState(0);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [locationLabel, setLocationLabel] = useState(initialView.hasLocation ? "Shared map view" : "Lower Manhattan, NY");
  const [view, setView] = useState<{ lat: number; lng: number; zoom: number }>(initialView);
  const [mapReady, setMapReady] = useState(false);
  const [mapAvailability, setMapAvailability] = useState<"loading" | "ready" | "unavailable">("loading");
  const [mapInstance, setMapInstance] = useState<MLMap | null>(null);

  const [result, setResult] = useState<AnalysisRecord | null>(null);
  const isExample = result?.status === "example";
  const [capturedTile, setCapturedTile] = useState<string | null>(null);
  const [activeIntervention, setActiveIntervention] = useState<InterventionKey | null>(null);
  const [interventionFeatures, setInterventionFeatures] = useState<InterventionFeature[]>([]);
  const [terrainEnabled, setTerrainEnabled] = useState(initialView.terrainEnabled);
  /** null follows the local relief in view. */
  const [terrainExaggeration, setTerrainExaggeration] = useState<number | null>(initialView.terrainExaggeration);
  const [liveRelief, setLiveRelief] = useState<number | null>(null);
  const [stormRainfallMm, setStormRainfallMm] = useState(STORM_RAINFALL_MM);
  const [stormResolution, setStormResolution] = useState<"low" | "medium" | "high">(STORM_RESOLUTION);
  const [realStorms, setRealStorms] = useState<RealStormEvent[]>([]);
  const [realStormsStatus, setRealStormsStatus] = useState<"idle" | "loading" | "ready" | "unavailable">("idle");
  const [selectedRealStormId, setSelectedRealStormId] = useState<string | null>(null);
  const selectedRealStorm = useMemo(
    () => realStorms.find((event) => event.id === selectedRealStormId) ?? null,
    [realStorms, selectedRealStormId]
  );
  const [simWarnings, setSimWarnings] = useState<string[]>([]);
  const [scenario, setScenario] = useState<Scenario>(EMPTY_SCENARIO);
  const [scenarioExport, setScenarioExport] = useState<ScenarioExport | null>(null);
  const [simResult, setSimResult] = useState<SimulationResponse | null>(null);
  const [futureSimResult, setFutureSimResult] = useState<SimulationResponse | null>(null);
  const [nowSeal, setNowSeal] = useState<StormSeal | null>(null);
  // The extent the current storm was routed on; exported so the pair can be replayed.
  const [stormExtent, setStormExtent] = useState<SimExtent | null>(null);
  const [possibleSeal, setPossibleSeal] = useState<StormSeal | null>(null);

  // Layer visibility toggles
  const [showFlowVectors, setShowFlowVectors] = useState(true);
  const [showRiskHeatmap, setShowRiskHeatmap] = useState(true);
  const [showDifference, setShowDifference] = useState(true);
  /** An exported experiment reopened here: its verification travels with the study. */
  const [reopened, setReopened] = useState<ImportedStudy | null>(null);
  const [eraId, setEraId] = useState<string>(initialView.eraId);
  const activeEra = getEra(eraId);
  // Keyed by era so a late report from the year just left is never shown
  // against the year now selected.
  const [eraStatus, setEraStatus] = useState<{ eraId: string; status: ImageryStatus } | null>(null);
  const [eraRetry, setEraRetry] = useState(0);
  const onEraStatus = useCallback(
    (status: ImageryStatus) => setEraStatus({ eraId, status }),
    [eraId]
  );
  const [compareEras, setCompareEras] = useState(false);
  const [compareView, setCompareView] = useState({ lat: initialView.lat, lng: initialView.lng, zoom: initialView.zoom });
  const pdfPending = useRef(false);
  const [exportingPDF, setExportingPDF] = useState(false);

  // Workbench drawer state
  const [drawerOpen, setDrawerOpen] = useState(true);
  /** Phones only: the study sheet is lowered so the map shows above it. */
  const [sheetPeek, setSheetPeek] = useState(false);
  const [introOpen, setIntroOpen] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [activeTab, setActiveTab] = useState<StudyTab>("overview");
  const workbenchScrollRef = useRef<HTMLDivElement>(null);
  const workbenchRef = useRef<HTMLElement>(null);
  const panelToggleRef = useRef<HTMLButtonElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const eraControlsRef = useRef<HTMLDivElement>(null);
  const introToggleRef = useRef<HTMLButtonElement>(null);
  const introMapButtonRef = useRef<HTMLButtonElement>(null);
  const introHasClosed = useRef(false);

  // Collapsing a panel must not leave keyboard focus inside hidden content.
  useEffect(() => {
    if (!drawerOpen) panelToggleRef.current?.focus({ preventScroll: true });
    else workbenchRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
  }, [drawerOpen]);
  useEffect(() => {
    if (!introOpen) {
      introHasClosed.current = true;
      introToggleRef.current?.focus({ preventScroll: true });
    } else if (introHasClosed.current) {
      introMapButtonRef.current?.focus({ preventScroll: true });
      introHasClosed.current = false;
    }
  }, [introOpen]);

  // The era timeline grows with its caption and wraps on narrow screens; the
  // map's zoom and locate controls sit beneath whatever height it has now.
  useEffect(() => {
    const timeline = eraControlsRef.current;
    const workspace = workspaceRef.current;
    if (!timeline || !workspace || typeof ResizeObserver === "undefined") return;
    const place = () => {
      // Hidden (side-by-side comparison): fall back to the stylesheet's offsets.
      if (timeline.offsetHeight === 0) workspace.style.removeProperty("--era-clearance");
      else workspace.style.setProperty("--era-clearance", `${Math.ceil(timeline.offsetTop + timeline.offsetHeight + 10)}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(timeline);
    return () => observer.disconnect();
  }, []);

  // Each tab is its own page of the study; arriving mid-scroll from the last
  // one hides its heading and its first control.
  useEffect(() => {
    if (workbenchScrollRef.current) workbenchScrollRef.current.scrollTop = 0;
  }, [activeTab]);

  // Narrow screens hand the whole map to the drawing tool. Wide ones keep the
  // drawer, so the map doesn't slide under the cursor and the tool list can
  // count shapes as they land.
  useEffect(() => {
    if (activeIntervention && window.innerWidth < 1024) {
      setDrawerOpen(false);
    }
  }, [activeIntervention]);

  // The launch panel advertises this accelerator. Keep it unavailable while
  // typing and route through runAnalysis so every normal guard still applies.
  useEffect(() => {
    const handleLaunchShortcut = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const isTyping = target?.matches("input, textarea, select, [contenteditable='true']");
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !isTyping) {
        event.preventDefault();
        void runAnalysis();
      }
    };
    window.addEventListener("keydown", handleLaunchShortcut);
    return () => window.removeEventListener("keydown", handleLaunchShortcut);
  });

  const determinism: DeterminismReport | null = useMemo(
    () => (nowSeal && possibleSeal ? checkStormDeterminism(nowSeal, possibleSeal) : null),
    [nowSeal, possibleSeal]
  );

  const [catalystFuture, setCatalystFuture] = useState<{
    scenario: Scenario;
    future: FutureState;
  } | null>(null);

  const workflow = useWorkflow();
  const advanceWorkflow = workflow.advance;
  const splitOpener = useRef<HTMLButtonElement>(null);
  const restoreSplitFocus = useRef(false);
  const closeSplitComparison = useCallback(() => {
    restoreSplitFocus.current = true;
    setSheetPeek(false);
    advanceWorkflow("REDESIGN");
  }, [advanceWorkflow]);
  useEffect(() => {
    if (workflow.state !== "COMPARE" && restoreSplitFocus.current) {
      restoreSplitFocus.current = false;
      splitOpener.current?.focus({ preventScroll: true });
    }
  }, [workflow.state]);

  // Escape abandons the shape in progress; Cmd/Ctrl+Z takes back the last one.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      const isTyping = target?.matches("input, textarea, select, [contenteditable='true']");
      if (e.key.toLowerCase() === "z" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !isTyping && workflow.state === "REDESIGN") {
        e.preventDefault();
        editorRef.current?.undo();
        return;
      }
      if (e.key === "Escape") {
        if (activeIntervention) {
          editorRef.current?.cancelDraft();
          setActiveIntervention(null);
          setDrawerOpen(true);
          toast.info("Drawing cancelled");
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIntervention, workflow.state]);

  const requestGeneration = useRef(0);
  const pendingRequest = useRef<"analysis" | "storm" | "import" | null>(null);
  const invalidateRequests = useCallback(() => {
    requestGeneration.current += 1;
    pendingRequest.current = null;
  }, []);
  useEffect(() => invalidateRequests, [invalidateRequests]);

  const invalidateFuture = () => {
    if (pendingRequest.current === "storm") {
      invalidateRequests();
      workflow.advance("REDESIGN");
    }
    setFutureSimResult(null);
    setPossibleSeal(null);
    setCatalystFuture(null);
    setScenarioExport(null);
  };

  const analyzedBBox: BBox | null = useMemo(
    () => (result ? parseBBox(result.bbox) : null),
    [result]
  );

  /** Real 1609 cover for the analyzed site, or an explicit "not surveyed" state. */
  const welikia1609 = useWelikia1609(analyzedBBox);

  /** Compiled public-record substrate beneath the study extent, or an explicit reason there is none. */
  const substrate = useUrbanSubstrate(analyzedBBox);
  const [showSubstrate, setShowSubstrate] = useState(false);
  /**
   * The substrate the current storm pair was routed with, settled once per
   * study: `null` until a storm has run (the live substrate is consulted
   * then), afterwards exactly what the runs recorded, including "none" for a
   * reopened study whose runs consulted no substrate. Exports describe this
   * and nothing else.
   */
  const [stormSubstrate, setStormSubstrate] = useState<{ evidence: SubstrateEvidence | null } | null>(null);

  /** Where the water moved: the cell-by-cell difference of a controlled NOW / POSSIBLE pair. */
  const difference = useMemo(
    () => (simResult && futureSimResult ? spatialDifference(simResult, futureSimResult) : null),
    [simResult, futureSimResult]
  );

  /** What each tool has placed, counting only the part that can be modeled. */
  const drawnByType = useMemo(() => {
    const totals: Partial<Record<InterventionKey, { count: number; areaM2: number }>> = {};
    for (const feature of interventionFeatures) {
      if (feature.type === "wetland" || !feature.eligibility.eligible) continue;
      const entry = (totals[feature.type] ??= { count: 0, areaM2: 0 });
      entry.count += 1;
      entry.areaM2 += feature.eligibility.validAreaM2;
    }
    return totals;
  }, [interventionFeatures]);
  const hasEligibleDrawing = Object.keys(drawnByType).length > 0;

  /** The redesign's headline figures, carried onto the map while drawing. */
  const liveProjection = useMemo(() => {
    if (!result || !hasEligibleDrawing) return null;
    return assessScenario(result.land_cover, scenario, recordAreaM2(result), DEFAULT_ASSUMPTIONS);
  }, [result, scenario, hasEligibleDrawing]);


  const currentAreaKm2 = analyzedBBox ? bboxAreaKm2(analyzedBBox) : viewportArea;

  // Keep the report's extent visible even when the camera moves elsewhere.
  useEffect(() => {
    if (!mapInstance || !result || !analyzedBBox) return;
    const hasStyle = () => {
      try { return Boolean(!mapInstance.getStyle || mapInstance.getStyle()); } catch { return false; }
    };
    if (!hasStyle() || !mapInstance.isStyleLoaded()) return;
    const id = "atlas-analysis-footprint";
    try {
      if (mapInstance.getSource(id)) return;
      mapInstance.addSource(id, { type: "geojson", data: analysesToGeoJSON([result]) });
      mapInstance.addLayer({
        id,
        type: "line",
        source: id,
        paint: { "line-color": "#bdd394", "line-width": 2, "line-dasharray": [3, 2] },
      });
    } catch {
      // Ignore layer additions if style was destroyed
    }
    return () => {
      if (!hasStyle()) return;
      try {
        if (mapInstance.getLayer(id)) mapInstance.removeLayer(id);
        if (mapInstance.getSource(id)) mapInstance.removeSource(id);
      } catch {
        // Ignore layer removals if style was destroyed
      }
    };
  }, [mapInstance, result, analyzedBBox]);

  // Resizing the dock changes the actual captured footprint as well as the canvas.
  useEffect(() => {
    if (!mapInstance) return;
    const observer = new ResizeObserver(() => mapInstance.resize());
    observer.observe(mapInstance.getContainer());
    return () => observer.disconnect();
  }, [mapInstance]);

  const onViewChange = useCallback(
    (v: { lat: number; lng: number; zoom: number }) => {
      setView(v);
      const bounds = mapRef.current?.getBounds();
      if (bounds) setViewportArea(bboxAreaKm2(bounds));
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set("lat", v.lat.toFixed(5));
          next.set("lng", v.lng.toFixed(5));
          next.set("zoom", v.zoom.toFixed(1));
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const copyShareLink = async () => {
    const url = mapViewUrl(window.location.href, { ...view, eraId, terrainEnabled, terrainExaggeration });
    try {
      await navigator.clipboard.writeText(url.toString());
      toast.success("Map view copied, including era and relief. Export experiment JSON to share a study.");
    } catch {
      toast.error("Couldn't access clipboard.");
    }
  };

  const goTo = (r: GeocodeResult & { zoom?: number }) => {
    mapRef.current?.flyTo(r.lat, r.lng, r.zoom ?? 14);
    setLocationLabel(r.label);
    setName(r.label.split(",")[0] || "Custom Watershed");
  };

  const resetScan = () => {
    invalidateRequests();
    setSheetPeek(false);
    setAnalysisError(null);
    setResult(null);
    setCapturedTile(null);
    setScenarioExport(null);
    setActiveTab("overview");
    setIntroOpen(true);
    setConfirmReset(false);
    setSimResult(null);
    setStormExtent(null);
    setFutureSimResult(null);
    setCatalystFuture(null);
    setNowSeal(null);
    setPossibleSeal(null);
    setStormSubstrate(null);
    setReopened(null);
    setActiveIntervention(null);
    setInterventionFeatures([]);
    setSimWarnings([]);
    setScenario(EMPTY_SCENARIO);
    workflow.reset();
  };

  /**
   * Reopen an exported experiment. The file is verified and replayed first;
   * the study then loads only from what this build recomputed, with the
   * verification shown beside it. A file that fails a check still opens, and
   * says which check.
   */
  const openExperimentFile = async (file: File) => {
    if (pendingRequest.current) return;
    resetScan();
    const generation = requestGeneration.current;
    pendingRequest.current = "import";
    try {
      const text = await readFileText(file);
      if (generation !== requestGeneration.current) return;
      const study = await importExperiment(text, {
        fetch: typeof fetch === "function" ? fetch.bind(globalThis) : null,
        substrateBaseUrl: publishedSubstrateBaseUrl(),
      });
      if (generation !== requestGeneration.current) return;
      // The routed grid the file carried becomes the grid any rerun here uses, so NOW keeps its identity.
      if (study.elevation && study.extent) rememberElevation(study.elevation, study.extent);
      const bounds = parseBBox(study.analysis.bbox);
      setResult(study.analysis);
      setName(study.analysis.name);
      setLocationLabel(study.analysis.location_label ?? study.analysis.name);
      if (bounds) mapRef.current?.fitBounds(bounds);
      setScenario(study.scenario);
      setInterventionFeatures(study.interventions);
      setStormExtent(study.extent);
      setStormSubstrate(study.now ? { evidence: study.substrate } : null);
      setNowSeal(study.storm);
      setPossibleSeal(study.possible && study.storm ? study.storm : null);
      setSimResult(study.now);
      setFutureSimResult(study.possible);
      setSimWarnings([...(study.now?.warnings ?? []), ...(study.possible?.warnings ?? [])]);
      if (study.possible) {
        const areaM2 = bounds ? bboxAreaKm2(bounds) * 1e6 : 0;
        setCatalystFuture({ scenario: study.scenario, future: projectFuture(study.analysis.land_cover, study.scenario, areaM2) });
      }
      setReopened(study);
      workflow.advance(study.possible ? "REDESIGN" : study.now ? "STORM_COMPLETE" : "ANALYZED");
      setActiveTab(study.possible ? "compare" : study.now ? "simulation" : "overview");
      setDrawerOpen(true);
      const failed = study.report.checks.filter((check) => !check.passed).length;
      if (failed === 0) toast.success("Experiment reopened: every check held.");
      else toast.warning(`Experiment reopened; ${failed} check${failed === 1 ? "" : "s"} did not hold. See Overview.`);
    } catch (e) {
      if (generation !== requestGeneration.current) return;
      const message = e instanceof ExperimentImportError ? e.message : "The file could not be opened as an experiment.";
      // A refused file is a normal outcome shown in the panel; only an unexpected failure is worth the console.
      if (e instanceof ExperimentImportError) console.warn(message);
      else console.error(e);
      setAnalysisError(message);
      toast.error(message);
    } finally {
      if (generation === requestGeneration.current) pendingRequest.current = null;
    }
  };

  const openExample = () => {
    resetScan();
    setResult(EXAMPLE_ANALYSIS);
    setName(EXAMPLE_ANALYSIS.name);
    setLocationLabel(EXAMPLE_ANALYSIS.location_label!);
    mapRef.current?.fitBounds(parseBBox(EXAMPLE_ANALYSIS.bbox)!);
    setDrawerOpen(true);
    workflow.advance("ANALYZED");
  };

  const runAnalysis = async () => {
    if (result || pendingRequest.current || !mapReady) return;
    setAnalysisError(null);
    resetScan();
    const generation = requestGeneration.current;
    pendingRequest.current = "analysis";
    workflow.advance("ANALYZING");
    setDrawerOpen(true);
    setActiveTab("overview");

    try {
      const bounds = mapRef.current?.getBounds() ?? null;
      const imageDataUrl = await mapRef.current?.captureImage();
      if (generation !== requestGeneration.current) return;
      if (!imageDataUrl) {
        setAnalysisError("Couldn’t capture imagery. Pan or zoom the map, then try again.");
        workflow.advance("SEARCH");
        return;
      }
      setCapturedTile(imageDataUrl);
      const { data, error } = await supabase.functions.invoke("analyze-terrain", {
        body: {
          name: isExample ? "Lower Manhattan Watershed" : name.trim() || "Analyzed Site",
          location_label: locationLabel.trim() || null,
          center_lat: view.lat,
          center_lng: view.lng,
          zoom: view.zoom,
          bbox: bounds,
          image_data_url: imageDataUrl,
        },
      });

      if (generation !== requestGeneration.current) return;
      if (error) {
        console.error("analyze-terrain failed:", error);
        setAnalysisError("The analysis service is unavailable. Try again, or explore the example below.");
        workflow.advance("SEARCH");
        return;
      }

      const analysis = (data as { analysis: AnalysisRecord }).analysis;
      const landCover = validateLandCover(analysis?.land_cover);
      if (!parseBBox(analysis.bbox) || !analysis.id || !analysis.created_at) throw new Error("Analysis response lacks study identity.");
      const score = computeAbsorptionScore(landCover);
      setResult({ ...analysis, land_cover: landCover, absorption_score: score, flood_risk: classifyFloodRisk(score) });
      workflow.advance("ANALYZED");
      toast.success("Surface permeability analysis complete.");
    } catch (e) {
      if (generation !== requestGeneration.current) return;
      console.error(e);
      setAnalysisError("The scan could not finish. Try again, or explore the example below.");
      workflow.advance("SEARCH");
    } finally {
      if (generation === requestGeneration.current) pendingRequest.current = null;
    }
  };

  const loadRealStorms = async () => {
    const lat = result?.center_lat ?? view.lat;
    const lng = result?.center_lng ?? view.lng;
    setRealStormsStatus("loading");
    const found = await fetchRealStorms(lat, lng);
    if (found.status === "observed" && found.events.length > 0) {
      setRealStorms(found.events);
      setRealStormsStatus("ready");
    } else {
      setRealStorms([]);
      setRealStormsStatus("unavailable");
    }
  };

  const runSimulation = async (isRerun = false) => {
    if (!result || pendingRequest.current) return;

    const bounds = analyzedBBox ?? (mapRef.current?.getBounds() as BBox | null);
    if (!bounds) {
      toast.error("No study extent is available yet.");
      return;
    }

    if (
      isRerun &&
      !interventionFeatures.some((feature) => feature.eligibility.eligible && feature.eligibility.validAreaM2 > 0)
    ) {
      toast.error("Draw a green-infrastructure polygon before rerunning the storm.");
      setActiveTab("mitigation");
      return;
    }

    const generation = requestGeneration.current;
    pendingRequest.current = "storm";
    setFutureSimResult(null);
    setPossibleSeal(null);
    setCatalystFuture(null);
    workflow.advance(isRerun ? "RERUN_STORM" : "STORM");
    setDrawerOpen(true);

    try {
      const extent = boundsToSimBBox(bounds);
      // NOW and POSSIBLE record the same settled substrate identity (or the same reason there is none).
      const describedSubstrate: SubstrateEvidence | null = stormSubstrate
        ? stormSubstrate.evidence
        : await substrate.resolve().then((resolved) => substrateEvidence(resolved.state, resolved.view));
      if (generation !== requestGeneration.current) return;
      const substrateHash = substrateRunKey(describedSubstrate?.state);
      const sealedStorm = nowSeal?.storm;
      const gridSize = LOCAL_GRID[(sealedStorm ?? { resolution: stormResolution }).resolution];
      // Real drainage inventory (NYC catch basins) — shared by NOW and POSSIBLE.
      const drainage =
        !sealedStorm || sealedStorm.includeDrainage
          ? await fetchDrainageGrid(extent, gridSize, gridSize)
          : undefined;
      const drainageObserved = drainage && drainage.status === "observed" && drainage.basins > 0;
      if (generation !== requestGeneration.current) return;
      const stormDefinition =
        sealedStorm ??
        buildStormDefinition(stormRainfallMm, stormResolution, selectedRealStorm, Boolean(drainageObserved));
      const seal = createStormSeal(stormDefinition);

      const size = LOCAL_GRID[stormDefinition.resolution];
      const nowSurface = buildRealitySurface({
        id: "now",
        baselineLayerHash: stableHash({ bbox: extent, cover: result.land_cover, status: result.status }),
        bbox: extent,
        rows: size,
        cols: size,
        features: [],
        provenance: SURFACE_PROVENANCE.map(source => ({ ...source, accessedAt: result.created_at, title: isExample ? "Illustrative example land cover" : "Inferred satellite land cover", status: isExample ? "illustrative" as const : "inferred" as const })),
        warnings: [],
      });

      const nowRun = await runLocalStorm({
        bbox: extent,
        rainfallDepthMm: stormDefinition.rainfallDepthMm,
        durationMinutes: stormDefinition.durationMinutes,
        resolution: stormDefinition.resolution,
        landCover: result.land_cover,
        modifiers: nowSurface.modifiers,
        surfaceId: "now",
        stormHash: stormDefinition.hash,
        surfaceHash: nowSurface.surfaceHash,
        substrateHash,
        hyetograph: stormDefinition.hyetograph,
        drainage: drainageObserved ? drainage : undefined,
      });
      if (generation !== requestGeneration.current) return;

      if (isRerun) {
        const possibleSurface = buildRealitySurface({
          id: "possible",
          baselineLayerHash: stableHash({ bbox: extent, cover: result.land_cover, status: result.status }),
          bbox: extent,
          rows: size,
          cols: size,
          features: interventionFeatures,
          provenance: SURFACE_PROVENANCE.map(source => ({ ...source, accessedAt: result.created_at, title: isExample ? "Illustrative example land cover" : "Inferred satellite land cover", status: isExample ? "illustrative" as const : "inferred" as const })),
          warnings: [],
        });
        const possibleRun = await runLocalStorm({
          bbox: extent,
          rainfallDepthMm: stormDefinition.rainfallDepthMm,
          durationMinutes: stormDefinition.durationMinutes,
          resolution: stormDefinition.resolution,
          landCover: result.land_cover,
          modifiers: possibleSurface.modifiers,
          surfaceId: "possible",
          stormHash: stormDefinition.hash,
          surfaceHash: possibleSurface.surfaceHash,
          expectedElevationHash: nowRun.elevationHash,
          substrateHash,
          hyetograph: stormDefinition.hyetograph,
          drainage: drainageObserved ? drainage : undefined,
        });
        if (generation !== requestGeneration.current) return;
        const areaM2 = bboxAreaKm2(bounds) * 1e6;
        const future = projectFuture(result.land_cover, scenario, areaM2);
        setSimResult(nowRun);
        setStormExtent(extent);
        setStormSubstrate({ evidence: describedSubstrate });
        setSimWarnings([...nowRun.warnings, ...possibleRun.warnings]);
        setNowSeal(seal);
        setPossibleSeal(seal);
        setFutureSimResult(possibleRun);
        setCatalystFuture({ scenario, future });
        workflow.advance("COMPARE");
        setActiveTab("compare");
        toast.success(
          possibleRun.waterBalance.runoffM3 < nowRun.waterBalance.runoffM3
            ? "Same storm, less runoff on the mitigated surface."
            : "Counterfactual storm complete."
        );
      } else {
        setSimResult(nowRun);
        setStormExtent(extent);
        setStormSubstrate({ evidence: describedSubstrate });
        setSimWarnings(nowRun.warnings);
        setNowSeal(seal);
        workflow.advance("STORM_COMPLETE");
        setActiveTab("simulation");
        // On a phone the full sheet would hide the result: lower it so the
        // routed water is what the visitor sees first.
        if (isSheetViewport()) setSheetPeek(true);
        toast.success(
          `${stormDefinition.rainfallDepthMm} mm design storm routed on ${nowRun.elevationStatus} terrain.`
        );
      }
    } catch (e) {
      if (generation !== requestGeneration.current) return;
      console.error(e);
      setPossibleSeal(null);
      setFutureSimResult(null);
      setCatalystFuture(null);
      toast.error("Hydrologic simulation failed. No new comparison was saved.");
      workflow.advance(isRerun ? "REDESIGN" : "ANALYZED");
    } finally {
      if (generation === requestGeneration.current) pendingRequest.current = null;
    }
  };

  const handleExportPDF = async () => {
    if (!result || pdfPending.current) return;
    pdfPending.current = true;
    setExportingPDF(true);
    try {
      const { generatePDFReport } = await import("@/lib/pdf-export");
      const doc = generatePDFReport(result, {
        includeMapImage: Boolean(capturedTile),
        scenario: scenarioExport ?? undefined,
      });
      doc.save(exportFilename(`${name || "resilience-report"}`, "pdf"));
      toast.success("PDF Resilience Dossier generated.");
    } catch (e) {
      console.error(e);
      toast.error("Error generating PDF dossier. Please retry.");
    } finally {
      pdfPending.current = false;
      setExportingPDF(false);
    }
  };

  const handleExportGeoJSON = () => {
    if (!result) return;
    downloadTextFile(
      exportFilename(name || "mannahatta-site", "geojson"),
      JSON.stringify(analysesToGeoJSON([result]), null, 2),
      "application/geo+json"
    );
    toast.success("GeoJSON boundary exported.");
  };

  // The quick way past an empty map: bioswale strips along the baseline's own
  // flow paths, added through the editor so they behave like hand drawings.
  const canSketch = Boolean(mapReady && simResult && hasCells(simResult) && stormExtent && nowSeal && interventionFeatures.length === 0 && !catalystFuture);
  const placeFlowSketch = () => {
    if (!simResult || !hasCells(simResult) || !stormExtent || !nowSeal) return;
    const size = LOCAL_GRID[nowSeal.storm.resolution];
    const grid = cachedElevation(stormExtent, size, size);
    if (!grid) {
      toast.error("The routed terrain is no longer available.", { description: "Route the storm again to sketch along its flow paths." });
      return;
    }
    const shapes = sketchAlongFlowPaths({ extent: stormExtent, elevation: grid.values, cells: simResult.cells, rainfallDepthMm: nowSeal.storm.rainfallDepthMm, visiblePaths: simResult.flow_paths });
    if (shapes.length === 0) {
      toast.info("No modeled flow path here is long enough to sketch along.", { description: "Choose a drawing tool and draw your own shapes instead." });
      return;
    }
    const added = editorRef.current?.addShapes(shapes.map((shape) => ({ id: `flow-sketch-${stableHash(shape.geometry)}`, type: "bioswales" as const, geometry: shape.geometry }))) ?? [];
    if (added.length === 0) {
      toast.error("The sketch could not be placed.", { description: "The drawing tools need a working map." });
      return;
    }
    const areaM2 = added.reduce((sum, feature) => sum + feature.areaM2, 0);
    toast.success(`${added.length} bioswale strips sketched along the modeled flow paths.`, {
      description: `${Math.round(areaM2).toLocaleString("en-US")} m² in all. Edit or delete them like your own drawings, then rerun the same storm.`,
    });
    if (isSheetViewport()) setSheetPeek(true);
  };

  const handleExportExperiment = () => {
    if (!result) return;
    try {
      const size = nowSeal ? LOCAL_GRID[nowSeal.storm.resolution] : 0;
      const elevation = stormExtent && size ? cachedElevation(stormExtent, size, size) : null;
      // A routed study describes the substrate its runs recorded; before any storm, the live one.
      const described = stormSubstrate
        ? stormSubstrate.evidence
        : substrate.status.phase === "ready"
          ? substrateEvidence(substrate.status.state, substrate.status.view)
          : substrate.status.phase === "unavailable"
            ? substrateEvidence(substrate.status.state, null)
            : null;
      const evidence = buildExperimentExport({ analysis: result, scenario, interventions: interventionFeatures, storm: nowSeal, now: simResult, possible: futureSimResult, extent: stormExtent, elevation, substrate: described });
      downloadTextFile(exportFilename(name || "mannahatta-experiment", "json"), JSON.stringify(evidence, null, 2), "application/json");
      toast.success("Experiment evidence exported.");
    } catch {
      toast.error("The experiment identities are incomplete or incompatible. Rerun the storm before exporting.");
    }
  };

  const handleExportCSV = () => {
    if (!result) return;
    downloadTextFile(
      exportFilename(name || "mannahatta-site", "csv"),
      analysesToCSV([result]),
      "text/csv"
    );
    toast.success("CSV attribute table exported.");
  };

  const stormBusy = workflow.state === "STORM" || workflow.state === "RERUN_STORM";
  const wasRouting = useRef(false);
  useEffect(() => {
    if (stormBusy) wasRouting.current = true;
    else if (wasRouting.current) {
      wasRouting.current = false;
      workbenchRef.current?.querySelector<HTMLElement>("[data-study-result]")?.focus({ preventScroll: true });
    }
  }, [stormBusy]);
  const navigateStudy = (tab: StudyTab) => {
    if (tab !== "mitigation" && activeIntervention) {
      editorRef.current?.cancelDraft();
      setActiveIntervention(null);
    }
    setActiveTab(tab);
    setSheetPeek(false);
    workbenchRef.current?.querySelector<HTMLElement>(`[data-study-step="${tab}"]`)?.focus({ preventScroll: true });
    if (tab === "mitigation" && !stormBusy) workflow.advance("REDESIGN");
  };
  const nextAction = (() => {
    if (activeTab === "overview") return { step: 1, label: "Choose a storm", hint: "Next: choose how much rain to test.", run: () => navigateStudy("simulation") };
    if (activeTab === "simulation") return simResult
      ? { step: 2, label: "Redesign the ground", hint: "Next: draw a change and test it with the same rain.", run: () => navigateStudy("mitigation") }
      : { step: 2, label: stormBusy ? "Routing storm…" : `Route ${stormRainfallMm} mm ${selectedRealStorm ? "recorded storm" : "storm"}`, hint: "This run establishes the baseline for your comparison.", run: () => void runSimulation(false) };
    if (activeTab === "mitigation") {
      if (!simResult) return { step: 3, label: "Choose a storm", hint: "Run a baseline storm before testing your drawings.", run: () => navigateStudy("simulation") };
      if (catalystFuture) return { step: 3, label: "Review comparison", hint: "Your redesign has been tested against the baseline.", run: () => navigateStudy("compare") };
      return { step: 3, label: stormBusy ? "Routing the same storm…" : "Rerun the same storm on the redesign", hint: hasEligibleDrawing ? `${interventionFeatures.filter((f) => f.eligibility.eligible && f.eligibility.validAreaM2 > 0).length} eligible drawings ready to test.` : "Draw at least one shape inside the study area to unlock the rerun.", disabled: !hasEligibleDrawing, run: () => void runSimulation(true) };
    }
    if (activeTab === "compare") {
      if (catalystFuture) return { step: 4, label: "Save or export", hint: "Keep a copy you can reopen or share as a report.", run: () => navigateStudy("export") };
      if (!simResult) return { step: 4, label: "Choose a storm", hint: "First, route rainfall over the current ground.", run: () => navigateStudy("simulation") };
      return hasEligibleDrawing
        ? { step: 4, label: "Test the redesign", hint: "Rerun the baseline storm over your drawings.", run: () => void runSimulation(true) }
        : { step: 4, label: "Draw interventions", hint: "Next: choose a drawing tool in Mitigation.", run: () => navigateStudy("mitigation") };
    }
    return { step: 5, label: "Save experiment (JSON)", hint: "Reopen this file here to restore and verify your study.", run: handleExportExperiment };
  })();

  return (
    <div className="atlas-app flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
      {/* 1. Permanent Professional Workstation Topbar */}
      <AppNav />

      {/* 2. Main GIS Viewport Area */}
      <main id="main" ref={workspaceRef} className={cn("atlas-workspace relative flex-1 min-h-0 w-full overflow-hidden", ((!result && introOpen) || (result && drawerOpen && workflow.state !== "COMPARE")) && "atlas-workspace--docked", workflow.state === "COMPARE" && "atlas-workspace--comparing")}>
        {/* Full-bleed Map Canvas */}
        <div className="atlas-map absolute inset-0 h-full">
          <MapView
            ref={mapRef}
            initialCenter={[initialView.lng, initialView.lat]}
            initialZoom={initialView.zoom}
            terrainEnabled={terrainEnabled}
            terrainExaggeration={terrainExaggeration ?? undefined}
            onReliefChange={setLiveRelief}
            presentDayBuildings={activeEra.presentDayBuildings}
            onReady={() => {
              setMapReady(true);
              const bounds = mapRef.current?.getBounds();
              if (bounds) setViewportArea(bboxAreaKm2(bounds));
              setMapInstance(mapRef.current?.getMap() ?? null);
            }}
            onViewChange={onViewChange}
            onAvailabilityChange={(state) => {
              setMapAvailability(state);
              if (state !== "ready") setMapReady(false);
            }}
          />

          {/* Era layer for the selected point on the timeline */}
          {activeEra.kind !== "live" && (
            <EraRasterLayer
              map={mapInstance}
              era={activeEra}
              onStatusChange={onEraStatus}
              retryToken={eraRetry}
            />
          )}

          {/* Historical timeline: 1609 → today → projected future */}
          <div ref={eraControlsRef} className="atlas-era-controls absolute right-4 top-3 z-30 max-w-[calc(100vw-2rem)]">
            <EraTimeline
              eraId={eraId}
              onChange={setEraId}
              onCompare={() => {
                const center = mapRef.current?.getCenter();
                setCompareView({
                  lat: center?.lat ?? view.lat,
                  lng: center?.lng ?? view.lng,
                  zoom: mapRef.current?.getZoom() ?? view.zoom,
                });
                setCompareEras(true);
              }}
              center={{ lat: view.lat, lng: view.lng }}
              status={
                activeEra.kind === "live"
                  ? undefined
                  : eraStatus?.eraId === eraId
                    ? eraStatus.status
                    : { phase: "loading" }
              }
              onRetry={() => setEraRetry((n) => n + 1)}
            />
          </div>

          {compareEras && <EraCompare
            open
            initialEraIds={[eraId === "today" ? "1609" : eraId, "today", "slr-3ft"]}
            onClose={() => setCompareEras(false)}
            center={{ lat: compareView.lat, lng: compareView.lng }}
            zoom={compareView.zoom}
            terrainEnabled={terrainEnabled}
            terrainExaggeration={terrainExaggeration ?? undefined}
          />}

          {showSubstrate && substrate.status.phase === "ready" && (
            <SubstrateLayer map={mapInstance} view={substrate.status.view} />
          )}

          {/* Hydrologic Inundation and Flow Vector Layers */}
          {simResult && showRiskHeatmap && (
            <RiskHeatmap map={mapInstance} riskZones={simResult.risk_zones ?? []} />
          )}
          {simResult && showFlowVectors && (
            <FlowLayer
              map={mapInstance}
              flowPaths={simResult.flow_paths ?? []}
              relief={terrainEnabled}
            />
          )}
          {simResult && terrainEnabled && showRiskHeatmap && (
            <FloodVolumeLayer
              map={mapInstance}
              riskZones={simResult.risk_zones ?? []}
            />
          )}
          {/* Where the water moved: only for a controlled pair, and never under the split-screen */}
          {difference?.status === "controlled" && showDifference && workflow.state !== "COMPARE" && (
            <DifferenceLayer map={mapInstance} difference={difference} extent={stormExtent} />
          )}

          {/* Interactive Direct Map Editor for Mitigations */}
          {workflow.state === "REDESIGN" && result && (
            <MapEditor
              ref={editorRef}
              map={mapInstance}
              bbox={result.bbox}
              features={interventionFeatures}
              onChange={(features) => { invalidateFuture(); setInterventionFeatures(features); }}
              cover={result.land_cover}
              onScenarioChange={(s) => { invalidateFuture(); setScenario(s); }}
              onDraftFeedback={(feedback) => {
                if (feedback && !feedback.eligible) toast.error("This drawing cannot be modeled.", { description: feedback.caveats.join(" ") || "Draw within the analyzed footprint." });
                else if (feedback?.invalidAreaM2 && feedback.invalidAreaM2 > 0.01) toast.info("Only the eligible part of this drawing is included.");
              }}
              activeIntervention={activeIntervention}
            />
          )}

          {/* Floating on-map drawing banner: the tool, how to draw, and what it's worth so far */}
          {workflow.state === "REDESIGN" && activeIntervention && (
            <div className="absolute bottom-12 sm:bottom-auto sm:top-32 left-1/2 -translate-x-1/2 z-40 w-full max-w-xl px-4">
              <div
                className="atlas-float animate-in fade-in slide-in-from-bottom-2 sm:slide-in-from-top-2"
                style={{ borderColor: `${INTERVENTION_COLORS[activeIntervention]}66` }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded"
                      style={{ background: INTERVENTION_COLORS[activeIntervention], color: "hsl(168 30% 8%)" }}
                      aria-hidden="true"
                    >
                      <Paintbrush className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium leading-snug text-foreground">
                        {INTERVENTIONS[activeIntervention].label}
                      </p>
                      <p className="text-[12px] leading-snug text-muted-foreground">
                        Tap or click at least 3 points, then the first point to close.{" "}
                        <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px]">Esc</kbd> cancels.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto">
                    {interventionFeatures.length > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => editorRef.current?.undo()}
                        className="h-8 gap-1 px-2 text-xs"
                        title="Undo last shape (Ctrl/⌘ Z)"
                      >
                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> Undo
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        editorRef.current?.cancelDraft();
                        setActiveIntervention(null);
                        setDrawerOpen(true);
                      }}
                      className="h-8 text-xs flex-1 sm:flex-none"
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        editorRef.current?.cancelDraft();
                        setActiveIntervention(null);
                        setDrawerOpen(true);
                      }}
                      className="atlas-primary h-8 text-xs flex-1 sm:flex-none"
                    >
                      Done drawing
                    </Button>
                  </div>
                </div>
                {liveProjection && (
                  <div className="atlas-draw-live" aria-live="polite">
                    <span>Score</span>
                    <strong>{liveProjection.baseScore.toFixed(0)}</strong>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    <strong data-up>{liveProjection.projectedScore.toFixed(0)}</strong>
                    <em>+{liveProjection.scoreDelta.toFixed(1)}</em>
                    <span className="atlas-draw-live-sep" aria-hidden="true" />
                    <span>Cost</span>
                    <strong>{formatCompactUSD(liveProjection.capexUSD)}</strong>
                  </div>
                )}
              </div>
            </div>
          )}

          <StormRain
            raining={workflow.state === "STORM" || workflow.state === "RERUN_STORM"}
            rainfallMm={nowSeal?.storm.rainfallDepthMm ?? stormRainfallMm}
          />

          {/* Split-Screen Comparative Mode */}
          {catalystFuture && workflow.state === "COMPARE" && (
            <CompareRealities
              open={true}
              onClose={closeSplitComparison}
              baseMap={mapInstance}
              currentScore={catalystFuture.future.impact.baseScore}
              futureScore={catalystFuture.future.impact.projectedScore}
              currentRisk={riskLabel(catalystFuture.future.impact.baseRisk)}
              futureRisk={riskLabel(catalystFuture.future.risk)}
              futureSimResult={futureSimResult}
              baseSimResult={simResult}
              illustrativeCover={isExample}
            />
          )}


        </div>

        {/* Tactical Military HUD & Spatial Command Palette */}
        <TacticalHUD
          lat={view.lat}
          lng={view.lng}
          zoom={view.zoom}
          surfaceAreaKm2={currentAreaKm2}
          absorptionScore={result ? Number(result.absorption_score) : undefined}
          locationName={locationLabel || name}
        />

        <CommandPalette
          onSelectCity={(city) => goTo(city)}
          onRunSimulation={() => runSimulation(false)}
          onExportPdf={handleExportPDF}
        />

        <MapKey
          place={(result ? result.location_label : locationLabel) || "Custom map view"}
          showFlow={Boolean(simResult && showFlowVectors && simResult.flow_paths.length > 0)}
          showPonding={Boolean(simResult && showRiskHeatmap && (simResult.risk_zones?.length ?? 0) > 0)}
          showDifference={difference?.status === "controlled" && showDifference && workflow.state !== "COMPARE"}
          rainfallMm={simResult ? nowSeal?.storm.rainfallDepthMm : undefined}
        />
        {!result && introOpen && workflow.state !== "ANALYZING" && (
          <aside id="study-start" className="atlas-intro" aria-label="Start a resilience study">
            <button ref={introMapButtonRef} type="button" className="atlas-map-switch" aria-controls="study-start" aria-expanded="true" onClick={() => setIntroOpen(false)}>
              <Compass size={16} aria-hidden="true" /> Explore the map <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <div>
              <h1>Could this place <br /><em>absorb more rain?</em></h1>
              <p className="atlas-intro-copy">Choose a place. Test a storm. Draw trees or rain gardens and see how the modeled runoff changes.</p>
            </div>
            <div className="atlas-search">
              <label htmlFor="location-search" className="atlas-eyebrow">01 / Find your place</label>
              <LocationSearch onSelect={goTo} />
              <div className="atlas-presets">
                {PRESETS.slice(0, 3).map((preset) => <button key={preset.label} type="button" onClick={() => goTo(preset)}>{preset.label.split(",")[0]} <ArrowRight size={11} aria-hidden="true" /></button>)}
              </div>
            </div>
            <div className="atlas-intro-action">
              <span className="atlas-eyebrow">02 / Read the landscape</span>
              {analysisError && <p role="alert" className="my-3 rounded border border-destructive/40 bg-destructive/10 p-3 text-xs leading-relaxed">{analysisError}</p>}
              <AnalysisLaunchPanel location={locationLabel || name} areaKm2={currentAreaKm2} mapReady={mapReady} mapUnavailable={mapAvailability === "unavailable"} onAnalyze={runAnalysis} onExample={openExample} onOpenFile={(file) => void openExperimentFile(file)} />
            </div>
            <Link to="/demos" className="atlas-demos-link">
              <span>New here? Try a one-minute demonstration</span>
              <small>A parking lot in Queens, a vineyard in Georgia, a degraded hillslope.</small>
            </Link>
            <div className="atlas-process"><span>Land cover</span><ArrowRight size={12} /><span>Rainfall</span><ArrowRight size={12} /><span>Possibilities</span></div>
          </aside>
        )}
        {!result && !introOpen && workflow.state !== "ANALYZING" && (
          <button ref={introToggleRef} type="button" className="atlas-panel-toggle" aria-controls="study-start" aria-expanded="false" onClick={() => setIntroOpen(true)}>
            <Compass size={17} aria-hidden="true" /> Choose a study area <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}

        {/* 4. Live Bottom-Right GPS Status Readout */}
        <div className="atlas-map-status absolute bottom-9 right-4 z-20 flex flex-col items-end gap-2">
          {nowSeal && (
            <StormTelemetryReadout
              seal={nowSeal}
              rerunSeal={possibleSeal}
              report={determinism}
            />
          )}
          {terrainEnabled && (
            <p className="max-w-[18rem] rounded-md border border-border bg-card/90 px-3 py-1.5 text-right text-[10px] leading-snug text-muted-foreground shadow-md backdrop-blur-md">
              {terrainExaggeration === null
                ? "Auto relief: the vertical scale follows the ground in view, so flat districts get lift and hills stay close to true scale."
                : terrainExaggeration === 1
                  ? "True scale: relief at its measured height."
                  : `Relief stretched ${terrainExaggeration}× vertically. Buildings keep their real height.`}
              {simResult && " Flood columns follow modeled depth at the same scale."}
              {isPastEra(activeEra) &&
                ` ${activeEra.label} is a flat ${activeEra.provenance === "reconstruction" ? "reconstruction" : "aerial photograph"} draped over today's terrain, not a 3D model of the city then. Today's buildings are hidden.`}
            </p>
          )}
          <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="3D terrain"
            onClick={() => setTerrainEnabled((value) => !value)}
            title={
              terrainEnabled
                ? "Return to a flat overhead view"
                : "Pitch the map to show relief, buildings, and routed accumulation"
            }
            aria-pressed={terrainEnabled}
            className={cn(
              "flex items-center gap-1.5 rounded-md border bg-card/90 backdrop-blur-md px-3 py-1.5 text-xs hover:text-foreground hover:bg-muted transition-colors shadow-md",
              terrainEnabled
                ? "border-primary/50 text-foreground"
                : "border-border text-muted-foreground"
            )}
          >
            <Mountain className={cn("h-3.5 w-3.5", terrainEnabled && "text-primary")} />
            <span className="hidden sm:inline">
              {terrainEnabled
                ? `3D on${liveRelief === null ? "" : ` (${liveRelief.toFixed(1)}×)`}`
                : "3D terrain"}
            </span>
          </button>
          {terrainEnabled && (
            <div
              role="group"
              aria-label="Vertical relief scale"
              className="flex items-center gap-1 rounded-md border border-border bg-card/90 backdrop-blur-md p-1 shadow-md text-xs"
            >
              {RELIEF_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setTerrainExaggeration(preset.value)}
                  aria-pressed={terrainExaggeration === preset.value}
                  className={cn(
                    "px-2 py-0.5 rounded font-mono text-[11px] transition-colors",
                    terrainExaggeration === preset.value
                      ? "bg-primary text-primary-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                  title={preset.title}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
          <button
            aria-label="Share map view"
            onClick={copyShareLink}
            title="Copy map view, era and relief"
            className="flex items-center gap-1.5 rounded-md border border-border bg-card/90 backdrop-blur-md px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shadow-md"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </button>
          <div className="rounded-md border border-border bg-card/90 backdrop-blur-md px-3 py-1.5 font-mono text-xs text-muted-foreground shadow-md">
            {Math.abs(view.lat).toFixed(4)}°{view.lat >= 0 ? "N" : "S"}, {Math.abs(view.lng).toFixed(4)}°{view.lng >= 0 ? "E" : "W"} · z{view.zoom.toFixed(1)}
          </div>
          </div>
        </div>

        {/* 6. Active Scanning Progress Modal */}
        {workflow.state === "ANALYZING" && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 w-[400px] max-w-[90vw]">
            <div className="panel rounded-xl border border-border p-6 shadow-2xl">
              <AnalyzingState tile={capturedTile} />
              <Button variant="outline" onClick={resetScan}>Cancel analysis</Button>
            </div>
          </div>
        )}

        {/* 7. Active Simulation Banner */}
        {(workflow.state === "STORM" || workflow.state === "RERUN_STORM") && (
          <div className="absolute top-32 left-1/2 -translate-x-1/2 z-40">
            <div className="atlas-float flex items-center gap-3 px-5" role="status">
              <Droplets className="h-4 w-4 animate-pulse text-[hsl(var(--water))]" aria-hidden="true" />
              <span className="text-sm text-foreground">
                {workflow.state === "STORM"
                  ? `Routing ${nowSeal?.storm.rainfallDepthMm ?? stormRainfallMm} mm of rain downhill…`
                  : "Routing the same storm over your redesign…"}
              </span>
            </div>
          </div>
        )}

        {/* 8. Docked Collapsible Workbench Drawer (When Analysis Results Exist) */}
        {result && (
          <aside
            id="study-workbench"
            ref={workbenchRef}
            aria-label="Urban Resilience Workbench"
            hidden={!drawerOpen || workflow.state === "COMPARE"}
            data-sheet={sheetPeek ? "peek" : "full"}
            className={cn(
              "atlas-results absolute top-0 bottom-0 left-0 z-30 border-r border-border bg-card flex flex-col",
              drawerOpen ? "translate-x-0" : "-translate-x-full"
            )}
          >
            <SheetGrip peek={sheetPeek} onPeekChange={setSheetPeek} controls="study-workbench" />
            <div className="atlas-results-head">
              <div className="min-w-0">
                <h2 className="atlas-results-title">{result.location_label || result.name}</h2>
                <p className="atlas-results-meta">
                  {currentAreaKm2.toFixed(2)} km² · {Math.round(currentAreaKm2 * 100)} ha
                  {simResult ? ` · ${simResult.metadata.elevation_status === "observed" ? "observed" : "illustrative"} terrain` : ""}
                  {reopened ? " · reopened evidence" : ""}
                </p>
                {analyzedBBox && <button type="button" className="atlas-locate-study" onClick={() => {
                  mapRef.current?.fitBounds(analyzedBBox, 50);
                  if (isSheetViewport()) setSheetPeek(true);
                }}><Compass size={13} aria-hidden="true" /> Locate study on map</button>}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (simResult || interventionFeatures.length > 0 || reopened) setConfirmReset(true);
                    else resetScan();
                  }}
                  className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1"
                  title="Reset and clear analysis"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setDrawerOpen(false)}
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  title="Collapse panel"
                  aria-label="Collapse panel"
                  aria-controls="study-workbench"
                  aria-expanded="true"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {isExample && <div className="atlas-example-notice"><strong>Illustrative example</strong><span>Explore the tools with sample data. Not a site assessment.</span></div>}
            <SheetSummary
              pair={catalystFuture && simResult && futureSimResult ? { nowM3: simResult.metadata.runoff_volume_m3, possibleM3: futureSimResult.metadata.runoff_volume_m3 } : null}
              showDifference={difference?.status === "controlled" && showDifference}
              showFlow={Boolean(simResult && showFlowVectors)}
            />

            <Tabs
              value={activeTab}
              onValueChange={(val) => navigateStudy(val as StudyTab)}
              className="atlas-workbench flex min-h-0 flex-1 flex-col"
            >
              <div className="atlas-steps shrink-0">
              <TabsList className="atlas-steps-list" aria-label="Study steps">
                {([
                  { value: "overview", label: "Overview", done: true },
                  { value: "simulation", label: "Storm", done: Boolean(simResult) },
                  { value: "mitigation", label: "Mitigation", done: interventionFeatures.some((f) => f.eligibility.eligible) },
                  { value: "compare", label: "Compare", done: Boolean(catalystFuture) },
                  { value: "export", label: "Export", done: false },
                ] as const).map((step) => (
                  <TabsTrigger key={step.value} value={step.value} className="atlas-step" data-study-step={step.value} data-done={step.done || undefined}>
                    <span className="atlas-step-mark" aria-hidden="true">
                      {step.done && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                    </span>
                    {step.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              </div>

            <TabsContent ref={workbenchScrollRef} value={activeTab} className="atlas-results-body mt-0 min-h-0 flex-1 overflow-y-auto" tabIndex={0}>
              <StudyGuide
                tab={activeTab}
                hasStorm={Boolean(simResult)}
                hasDrawings={hasEligibleDrawing}
                hasComparison={Boolean(catalystFuture)}
                busy={workflow.state === "STORM" || workflow.state === "RERUN_STORM"}
                showAction={false}
                onNavigate={navigateStudy}
              />
              {activeTab === "overview" && (
                <div className="atlas-tab">
                  {reopened && <ReplayReadout study={reopened} />}
                  <GroundReading analysis={result} />

                  <section className="atlas-section" aria-labelledby="land-cover-title">
                    <h3 id="land-cover-title" className="atlas-section-title">What the ground is made of</h3>
                    <p className="atlas-section-note mb-4">Classified land cover and the hydrologic weight each class carries.</p>
                    <LandCoverBreakdown cover={result.land_cover} />
                  </section>

                  <details className="atlas-disclosure">
                    <summary>Explore the score, sources and limitations</summary>
                    <section className="atlas-section"><AbsorptionScoreGauge score={Number(result.absorption_score)} /></section>
                    <BaselineComparison score={Number(result.absorption_score)} className="atlas-section" />
                    <EvidencePanel analysis={result} image={capturedTile ?? result.image_data_url} />
                    <HowDoWeKnow />
                    <UrbanSubstratePanel status={substrate.status} showOnMap={showSubstrate} onShowOnMap={setShowSubstrate} />
                    <Historical1609Panel state={welikia1609} presentScore={Number(result.absorption_score)} />
                  </details>

                  <section className="atlas-section" aria-labelledby="recs-title">
                    <h3 id="recs-title" className="atlas-section-title mb-4">Where to start</h3>
                    <RecommendationsList items={result.recommendations ?? []} />
                  </section>


                </div>
              )}

              {activeTab === "simulation" && (
                <div className="atlas-tab">
                  {reopened && <ReplayReadout study={reopened} compact />}
                  {simResult && <StormReading result={simResult} illustrativeCover={Boolean(isExample)} />}
                  <details key={simResult ? "result" : "setup"} open={!simResult} data-setup={!simResult || undefined} className="atlas-disclosure">
                    <summary>{simResult ? "Storm inputs, water balance and map layers" : "Rainfall settings"}</summary>
                  <section className="atlas-section atlas-section--lead" aria-labelledby="storm-title">
                    <h3 id="storm-title" className={cn("atlas-section-title", !simResult && "sr-only")}>Where does the rain go?</h3>


                    {nowSeal ? (
                      <>
                        <div className="atlas-sealed mt-5">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <strong>{nowSeal.storm.rainfallDepthMm} mm in {nowSeal.storm.durationMinutes} min{nowSeal.storm.eventLabel ? ` — ${nowSeal.storm.eventLabel} (recorded)` : ""}</strong>
                            <span>
                              {nowSeal.storm.resolution.charAt(0).toUpperCase() + nowSeal.storm.resolution.slice(1)} grid · {LOCAL_GRID[nowSeal.storm.resolution]}² cells
                            </span>
                          </div>
                          <em>Sealed</em>
                        </div>
                        <p className="atlas-section-note mt-2">The redesign will face this exact storm. Reset the study to choose another.</p>
                      </>
                    ) : (
                      <>
                      <div className="atlas-control mt-5">
                        <label htmlFor="storm-rainfall" className="atlas-control-label">
                          <span>Rainfall depth</span>
                          <span className="atlas-control-value">
                            {stormRainfallMm}
                            <small>mm</small>
                          </span>
                        </label>
                        <input
                          id="storm-rainfall"
                          type="range"
                          min="5"
                          max="200"
                          step="5"
                          value={stormRainfallMm}
                          disabled={workflow.state === "STORM" || workflow.state === "RERUN_STORM" || selectedRealStorm !== null}
                          onChange={(event) => setStormRainfallMm(Number(event.target.value))}
                          className="atlas-range"
                          style={{ "--fill": `${((stormRainfallMm - 5) / 195) * 100}%` } as CSSProperties}
                        />
                        <div className="atlas-range-ticks" aria-hidden="true"><span>5 mm</span><span>200 mm</span></div>
                        <div className="atlas-rain-presets" role="group" aria-label="Quick rainfall amounts">
                          {[25, 50, 100].map((depth) => <button key={depth} type="button" aria-pressed={stormRainfallMm === depth && !selectedRealStorm} disabled={stormBusy || Boolean(selectedRealStorm)} onClick={() => setStormRainfallMm(depth)}>{depth} mm</button>)}
                        </div>
                      </div>

                      <details className="atlas-disclosure mt-5"><summary>Terrain detail and recorded rainfall</summary>
                      <div className="atlas-control mt-5">
                        <span className="atlas-control-label" id="storm-resolution-label">Terrain resolution</span>
                        <div role="radiogroup" aria-labelledby="storm-resolution-label" className="atlas-segmented">
                          {(["low", "medium", "high"] as const).map((level) => (
                            <button
                              key={level}
                              type="button"
                              role="radio"
                              aria-checked={stormResolution === level}
                              disabled={workflow.state === "STORM" || workflow.state === "RERUN_STORM"}
                              onClick={() => setStormResolution(level)}
                            >
                              {level.charAt(0).toUpperCase() + level.slice(1)}
                              <small>{LOCAL_GRID[level]}²</small>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="atlas-control mt-5">
                        <span className="atlas-control-label" id="real-storms-label">
                          <span>Real recorded storms</span>
                          {selectedRealStorm && (
                            <span className="atlas-control-value">{selectedRealStorm.label}</span>
                          )}
                        </span>
                        {realStormsStatus === "idle" && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full"
                            onClick={loadRealStorms}
                          >
                            Find real storms for this place
                          </Button>
                        )}
                        {realStormsStatus === "loading" && (
                          <p className="atlas-section-note flex items-center gap-2">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            Reading two years of recorded rainfall…
                          </p>
                        )}
                        {realStormsStatus === "unavailable" && (
                          <p className="atlas-section-note">
                            No recorded storm archive answered for this place — the design storm below still works.
                          </p>
                        )}
                        {realStormsStatus === "ready" && (
                          <div role="radiogroup" aria-labelledby="real-storms-label" className="mt-2 space-y-1.5">
                            <button
                              type="button"
                              role="radio"
                              aria-checked={selectedRealStormId === null}
                              onClick={() => setSelectedRealStormId(null)}
                              className={`w-full rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                                selectedRealStormId === null
                                  ? "border-primary bg-primary/10 text-foreground"
                                  : "border-border/70 bg-muted/30 text-muted-foreground hover:border-border"
                              }`}
                            >
                              <strong>Design storm</strong> — your own depth, one uniform hour
                            </button>
                            {realStorms.map((event) => (
                              <button
                                key={event.id}
                                type="button"
                                role="radio"
                                aria-checked={selectedRealStormId === event.id}
                                onClick={() => {
                                  setSelectedRealStormId(event.id);
                                  setStormRainfallMm(Math.round(event.totalDepthMm));
                                }}
                                className={`w-full rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                                  selectedRealStormId === event.id
                                    ? "border-primary bg-primary/10 text-foreground"
                                    : "border-border/70 bg-muted/30 text-muted-foreground hover:border-border"
                                }`}
                              >
                                <strong>{event.label}</strong> — {event.totalDepthMm} mm over{" "}
                                {Math.round(event.durationMinutes / 60)} h, peak {event.peakIntensityMmH} mm/h
                              </button>
                            ))}
                            <p className="atlas-section-note">
                              Recorded hourly rainfall from the Open-Meteo archive (reanalysis blended with
                              station observations), last two years near this place.
                            </p>
                          </div>
                        )}
                      </div>

                      </details>

                      {analyzedBBox && (() => {
                        const depth = stormRainfallMm;
                        const rainVolume = bboxAreaKm2(analyzedBBox) * 1e6 * depth / 1000;
                        const estimate = estimateRunoffVolumeM3(result.land_cover, depth, analyzedBBox);
                        return (
                          <dl className="atlas-stats atlas-stats--estimate mt-5" aria-live="polite">
                            <div><dt>Rain on the site</dt><dd>{Math.round(rainVolume).toLocaleString()}<small>m³</small></dd></div>
                            <div><dt>Estimated runoff</dt><dd className="text-primary" data-testid="storm-estimate-runoff">{Math.round(estimate).toLocaleString()}<small>m³</small></dd></div>
                          </dl>
                        );
                      })()}
                      <p className="atlas-section-note mt-3">
                        Rational Method estimate: rainfall × area × weighted runoff coefficient. Routing adds the terrain: where the water travels, and where it collects.
                      </p>
                      </>
                    )}


                    <p className="atlas-section-note">
                      Rainfall is routed downhill on{" "}
                      {simResult?.metadata.elevation_status === "observed"
                        ? "observed Terrarium terrain"
                        : simResult
                          ? "illustrative terrain"
                          : "Terrarium elevation"}
                      . Surface cover sets how much water the model holds back. These are modeled results, not a flood forecast.
                    </p>
                  </section>

                  {simResult && (
                    <>
                      <section className="atlas-section" aria-labelledby="storm-result-title">
                        <h3 id="storm-result-title" className="atlas-section-title">Detailed storm results</h3>
                        <dl className="atlas-stats mt-4">
                          <div>
                            <dt>Runoff</dt>
                            <dd>{Math.round(simResult.metadata.runoff_volume_m3 ?? 0).toLocaleString()}<small>m³</small></dd>
                          </div>
                          <div>
                            <dt>Infiltrated</dt>
                            <dd className="text-primary">
                              {Math.round(
                                simResult.metadata.infiltrated_volume_m3 ??
                                  Math.max(
                                    0,
                                    (simResult.metadata.rainfall_volume_m3 ?? 0) -
                                      (simResult.metadata.runoff_volume_m3 ?? 0)
                                  )
                              ).toLocaleString()}<small>m³</small>
                            </dd>
                          </div>
                          <div>
                            <dt>Peak discharge</dt>
                            <dd>{(simResult.metadata.peak_discharge_m3s ?? 0).toFixed(1)}<small>m³/s</small></dd>
                          </div>
                          <div>
                            <dt>Flow paths</dt>
                            <dd>{simResult.flow_paths.length}<small>routed</small></dd>
                          </div>
                        </dl>

                        {simResult.metadata.hydrograph &&
                          simResult.metadata.hydrograph.length > 1 && (
                            <ErrorBoundary fallback={<p role="alert" className="text-xs text-muted-foreground">The hydrograph could not load. Your storm results and experiment export remain available.</p>}>
                              <Suspense fallback={<p role="status" className="text-xs text-muted-foreground">Loading hydrograph…</p>}>
                                <StormHydrograph
                                  series={simResult.metadata.hydrograph}
                                  peakM3s={simResult.metadata.peak_discharge_m3s ?? 0}
                                />
                              </Suspense>
                            </ErrorBoundary>
                          )}

                        {simResult.metadata.rainfall_volume_m3 != null && (
                          <WaterBalanceMeter
                            className="mt-6"
                            balance={{
                              rainfallM3: simResult.metadata.rainfall_volume_m3,
                              infiltratedM3: simResult.metadata.infiltrated_volume_m3 ?? 0,
                              storedM3: simResult.metadata.stored_volume_m3 ?? 0,
                              runoffM3: simResult.metadata.runoff_volume_m3 ?? 0,
                              closureErrorM3: 0,
                            }}
                          />
                        )}

                        <dl className="atlas-stats mt-4" data-testid="storm-real-inputs">
                          <div>
                            <dt>Rainfall</dt>
                            <dd className="text-sm">
                              {simResult.metadata.rainfall_source === "observed"
                                ? `Recorded${nowSeal?.storm.eventLabel ? ` · ${nowSeal.storm.eventLabel}` : ""}`
                                : "Design storm"}
                            </dd>
                          </div>
                          <div>
                            <dt>Drainage</dt>
                            <dd className="text-sm">
                              {(simResult.metadata.drainage_basins ?? 0) > 0
                                ? `${simResult.metadata.drainage_basins} catch basins took ${Math.round(simResult.metadata.drained_volume_m3 ?? 0).toLocaleString()} m³`
                                : "No drain data here"}
                            </dd>
                          </div>
                        </dl>
                        {simWarnings.filter((warning) => warning !== ROUTED_ZONES_CAVEAT).length > 0 && (
                          <p className="atlas-section-note mt-4">{simWarnings.filter((warning) => warning !== ROUTED_ZONES_CAVEAT)[0]}</p>
                        )}
                        <p className="atlas-section-note mt-3" role="note">
                          <strong className="text-foreground">How do we know? </strong>
                          {ROUTED_ZONES_CAVEAT}
                        </p>
                      </section>

                      <section className="atlas-section" aria-labelledby="layers-title">
                        <h3 id="layers-title" className="atlas-section-title">On the map</h3>
                        <div className="atlas-toggles mt-3">
                          <label className="atlas-toggle">
                            <span className="atlas-toggle-swatch atlas-toggle-swatch--pond" aria-hidden="true" />
                            <span className="flex-1">
                              Routed accumulation
                              <small>Where this model sends water · not flood depth</small>
                            </span>
                            <Switch checked={showRiskHeatmap} onCheckedChange={setShowRiskHeatmap} aria-label="Show routed accumulation" />
                          </label>
                          <label className="atlas-toggle">
                            <span className="atlas-toggle-swatch atlas-toggle-swatch--flow" aria-hidden="true" />
                            <span className="flex-1">
                              Flow paths
                              <small>Animated, source to outlet</small>
                            </span>
                            <Switch checked={showFlowVectors} onCheckedChange={setShowFlowVectors} aria-label="Show flow paths" />
                          </label>
                        </div>
                      </section>


                    </>
                  )}
                  </details>
                </div>
              )}

              {activeTab === "mitigation" && (
                <div className="atlas-tab">
                  <section className="atlas-section atlas-section--lead" aria-labelledby="mitigation-title">
                    {canSketch && <FlowSketchOffer onSketch={placeFlowSketch} />}
                    <h3 id="mitigation-title" className="atlas-section-title mb-2">Drawing tools</h3>

                    {!mapReady && <p role="status" className="atlas-study-reading-basis mb-4">{mapAvailability === "unavailable" ? "The live map is unavailable." : "The live map is loading."} Drawing needs a working map. You can still explore planning assumptions below or reopen a saved experiment.</p>}
                    <ScenarioStudio
                      cover={result.land_cover}
                      bbox={result.bbox}
                      scenario={scenario}
                      activeIntervention={activeIntervention}
                      onInterventionSelect={(key) => {
                        setActiveIntervention(activeIntervention === key ? null : key);
                        if (workflow.state !== "REDESIGN") {
                          workflow.advance("REDESIGN");
                        }
                      }}
                      onClearDrawings={() => editorRef.current?.clear()}
                      onScenarioExport={setScenarioExport}
                      drawn={drawnByType}
                      unavailable={mapReady ? UNAVAILABLE_TOOLS : Object.fromEntries(INTERVENTION_ORDER.map((key) => [key, "Reconnect the live map to draw an intervention."]))}
                    />
                  </section>

                  <details className="atlas-disclosure">
                    <summary>Explore a target and installation budget</summary>
                    <PlanningEnvelope cover={result.land_cover} areaM2={recordAreaM2(result)} />
                  </details>

                  <details className="atlas-disclosure">
                    <summary>Explore other rainfall amounts</summary>
                    <p className="atlas-section-note mb-4">
                      Explore rainfall sensitivity with a land-cover estimate, then route the same storm to compare drawn geometry with D8 terrain flow.
                    </p>
                    <StormComparison cover={result.land_cover} scenario={scenario} areaM2={currentAreaKm2 * 1e6} />
                  </details>


                </div>
              )}

              {activeTab === "compare" && (
                <div className="atlas-tab">
                  {reopened && <ReplayReadout study={reopened} compact />}
                  <section className="atlas-section atlas-section--lead" aria-labelledby="compare-title">
                    {simResult && futureSimResult && catalystFuture && <ComparisonReading now={simResult} possible={futureSimResult} illustrativeCover={Boolean(isExample)} costUSD={catalystFuture.future.impact.capexUSD} />}
                    <h3 id="compare-title" className="atlas-section-title">Same storm, two grounds</h3>
                    <p className="atlas-section-note">
                      {isExample
                        ? "The same sealed storm is routed over illustrative land cover, then over your drawn interventions."
                        : "The same sealed storm and terrain are routed over the current surface and the mitigated surface."}
                    </p>

                    {catalystFuture ? (
                      <>
                        <details className="atlas-disclosure"><summary>Detailed scores and comparison conditions</summary>
                        <div className="atlas-versus mt-5">
                          <div>
                            <span>Today</span>
                            <strong>{catalystFuture.future.impact.baseScore.toFixed(0)}</strong>
                            <em>{riskLabel(catalystFuture.future.impact.baseRisk)} runoff band</em>
                          </div>
                          <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                          <div data-future>
                            <span>Redesigned</span>
                            <strong>{catalystFuture.future.impact.projectedScore.toFixed(0)}</strong>
                            <em>+{Math.round(catalystFuture.future.impact.scoreDelta)} pts</em>
                          </div>
                        </div>

                        <dl className="atlas-ledger mt-5">
                          {simResult?.metadata.runoff_volume_m3 != null &&
                            futureSimResult?.metadata.runoff_volume_m3 != null && (
                              <div>
                                <dt>Routed storm runoff</dt>
                                <dd>
                                  {Math.round(simResult.metadata.runoff_volume_m3).toLocaleString()} → {Math.round(futureSimResult.metadata.runoff_volume_m3).toLocaleString()} m³
                                  {simResult.metadata.runoff_volume_m3 > 0 && (
                                    <span className="atlas-delta">
                                      {Math.round(((futureSimResult.metadata.runoff_volume_m3 - simResult.metadata.runoff_volume_m3) / simResult.metadata.runoff_volume_m3) * 100)}%
                                    </span>
                                  )}
                                </dd>
                              </div>
                            )}
                          <div>
                            <dt>Added retention</dt>
                            <dd>{Math.round(catalystFuture.future.impact.addedRetentionM3).toLocaleString()} m³/yr</dd>
                          </div>
                          <div>
                            <dt>Estimated investment</dt>
                            <dd>${Math.round(catalystFuture.future.impact.capexUSD).toLocaleString()}</dd>
                          </div>
                        </dl>

                        {simResult && futureSimResult && (() => {
                          const control = controlledComparison(simResult, futureSimResult);
                          return (
                            <details className="mt-4 text-xs">
                              <summary className="cursor-pointer">
                                {control.valid
                                  ? `Controlled: ${control.fixed.length} conditions held fixed; only the drawn surface changed`
                                  : "Not a controlled comparison — see what differs"}
                              </summary>
                              <ul className="mt-2 space-y-1 text-muted-foreground">
                                {control.fixed.map((variable) => (
                                  <li key={variable.id}>{variable.identical ? "✓" : "✗"} {variable.label}</li>
                                ))}
                                <li>{control.treatment.identical ? "✗" : "✓"} Intervention surface changed</li>
                                {control.violations.map((violation) => (
                                  <li key={violation} className="text-destructive">{violation}</li>
                                ))}
                              </ul>
                            </details>
                          );
                        })()}

                        </details>
                        <Button
                          ref={splitOpener}
                          disabled={!mapReady}
                          onClick={() => workflow.advance("COMPARE")}
                          className="atlas-primary mt-6 w-full h-11 text-sm font-medium gap-2"
                        >
                          <Compass className="h-4 w-4" /> Open split-screen comparison
                        </Button>
                        {!mapReady && <p className="atlas-section-note mt-3">Split-screen maps need a working live map. Your numerical comparison and exports are still available.</p>}
                      </>
                    ) : (
                      <div className="atlas-empty mt-5">
                        <p>Nothing to compare yet.</p>
                        <p>{!simResult ? "Route a baseline storm first, then draw interventions and rerun the same storm. Use the next step below to get started." : "Draw at least one intervention in Mitigation, then rerun the same storm on the redesign. Use the next step below to continue."}</p>
                      </div>
                    )}
                  </section>
                  {catalystFuture && <WhereTheWaterMoved difference={difference} shown={showDifference} onShow={setShowDifference} />}
                </div>
              )}

              {activeTab === "export" && (
                <div className="atlas-tab">
                  <section className="atlas-section atlas-section--lead" aria-labelledby="export-title">
                    <h3 id="export-title" className="atlas-section-title">Take the study with you</h3>
                    <p className="atlas-section-note">
                      Save a file to reopen this study, or download a readable report to share.
                      {isExample ? " Example exports are labelled as illustrative." : ""}
                    </p>

                    <div className="atlas-exports mt-5">
                      <button type="button" onClick={handleExportExperiment}>
                        <FileJson className="h-4 w-4" aria-hidden="true" />
                        <span><strong>Experiment evidence (JSON)</strong><small>Question, inputs with evidence status, drawings, assumptions, sealed storm, elevation grid, urban substrate identity, routed outputs and where the water moved — replayable here or on the command line</small></span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button type="button" onClick={handleExportPDF} disabled={exportingPDF} aria-busy={exportingPDF}>
                        <FileText className="h-4 w-4" aria-hidden="true" />
                        <span>
                          <strong>{exportingPDF ? "Preparing PDF…" : "PDF resilience dossier"}</strong>
                          <small>Formatted report with charts and recommendations</small>
                        </span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button type="button" onClick={handleExportGeoJSON}>
                        <FileJson className="h-4 w-4" aria-hidden="true" />
                        <span>
                          <strong>GeoJSON feature layers</strong>
                          <small>Study boundary and land-cover attributes for QGIS or ArcGIS</small>
                        </span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button type="button" onClick={handleExportCSV}>
                        <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                        <span>
                          <strong>Attribute table (CSV)</strong>
                          <small>Tabular percentages and hydrologic scores</small>
                        </span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <label>
                        <FolderOpen className="h-4 w-4" aria-hidden="true" />
                        <span>
                          <strong>Open an experiment file</strong>
                          <small>Verify a JSON export against this build — evidence hash, storm seal, elevation, substrate tiles, every routed volume and where the water moved — then reopen it. Nothing is shown that this build did not recompute.</small>
                        </span>
                        <input
                          type="file"
                          accept=".json,application/json"
                          className="sr-only"
                          aria-label="Open an experiment file"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) void openExperimentFile(file);
                            event.target.value = "";
                          }}
                        />
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </label>
                    </div>
                  </section>
                </div>
              )}
            </TabsContent>
            <StudyActionBar step={nextAction.step} label={nextAction.label} hint={nextAction.hint} disabled={nextAction.disabled} busy={stormBusy} onAction={nextAction.run} />
            </Tabs>
          </aside>
        )}

        {/* Expand Sidebar Tab Handle (when drawer is collapsed) */}
        {result && !drawerOpen && workflow.state !== "COMPARE" && (
          <button
            ref={panelToggleRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="atlas-panel-toggle"
            aria-controls="study-workbench"
            aria-expanded="false"
            title="Show study results and controls"
          >
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span>Show study</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </main>
      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start a new study?</AlertDialogTitle>
            <AlertDialogDescription>This clears the current storm, drawings and comparison from this workspace. Export experiment JSON first if you want to reopen your work later.</AlertDialogDescription>
          </AlertDialogHeader>
          <Button variant="outline" onClick={handleExportExperiment}><FileJson size={16} className="mr-2" aria-hidden="true" /> Export current study (JSON)</Button>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep working</AlertDialogCancel>
            <AlertDialogAction onClick={resetScan}>Start new study</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
