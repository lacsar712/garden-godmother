'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  getPlants,
  getPlantCalendar,
  getPlantStats,
  getPlantVarieties,
  getPlantTips,
  getPlantDetails,
  getBeds,
  getTrays,
  getTrayGrid,
  getBedGrid,
  getPlantCompatiblePlanters,
  getGroundPlants,
} from '../api';
import { useAuth } from '../auth-context';
import {
  type Plant,
  type PlantCalendar,
  type PlantStatsData,
  type Variety,
  type PlantDetails,
  type CompanionData,
  type BedCrossRef,
  type TrayCrossRef,
  type GroundCrossRef,
  type PlanterCompat,
  type PlantFilters,
  type VarietySortOption,
  createDefaultFilters,
  buildPlantQuery,
  countActiveFilters,
  countSupportFilters,
  countTraitFilters,
  findCompanionData,
  getCompanionCardClass,
  filterAndSortVarieties,
} from './plants-lib';

// All state and data fetching for the Plant Library page lives here.
// The page component only renders and forwards user actions to this hook.
export function usePlantLibrary() {
  const { user } = useAuth();
  const isAuthenticated = !!user;

  const searchParams = useSearchParams();
  const highlightPlantId = searchParams.get('highlight') ? Number(searchParams.get('highlight')) : null;

  const [plants, setPlants] = useState<Plant[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<PlantStatsData | null>(null);

  // Full, unfiltered plant list — loaded once. Feeds both the companion
  // typeahead names and the companion/antagonist card styling (previously
  // these triggered two separate getPlants({}) requests).
  const [libraryPlants, setLibraryPlants] = useState<Plant[] | null>(null);

  // ── Filters ──────────────────────────────────────────────────────────
  const [filters, setFilters] = useState<PlantFilters>(createDefaultFilters);
  const updateFilters = useCallback((patch: Partial<PlantFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);
  const clearFilters = useCallback(() => setFilters(createDefaultFilters()), []);

  // Debounced search box
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.searchQuery), 300);
    return () => clearTimeout(timer);
  }, [filters.searchQuery]);

  // Query/count logic uses the debounced search text
  const effectiveFilters = useMemo<PlantFilters>(
    () => ({ ...filters, searchQuery: debouncedSearch }),
    [filters, debouncedSearch],
  );

  const activeFilterCount = useMemo(() => countActiveFilters(effectiveFilters), [effectiveFilters]);
  const supportActiveCount = useMemo(() => countSupportFilters(filters), [filters]);
  const traitActiveCount = useMemo(() => countTraitFilters(filters), [filters]);

  // ── Static data fetches ──────────────────────────────────────────────
  useEffect(() => {
    getPlantStats().then(setStats).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    getPlants({})
      .then((all) => { if (!cancelled) setLibraryPlants(all); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const allPlantNames = useMemo(
    () => (libraryPlants ?? []).map((p) => p.name).sort(),
    [libraryPlants],
  );

  const companionData = useMemo<CompanionData | null>(
    () => findCompanionData(libraryPlants ?? [], filters.companionOfPlant),
    [libraryPlants, filters.companionOfPlant],
  );

  const companionCardClass = useCallback(
    (plantName: string) => getCompanionCardClass(companionData, plantName),
    [companionData],
  );

  // ── Filtered plant list ──────────────────────────────────────────────
  useEffect(() => {
    const query = buildPlantQuery(effectiveFilters);
    // With no active filters the one-time library fetch is the source of
    // truth: wait for it and reuse it instead of firing a duplicate
    // getPlants({}) for the list (this also serves names/companions).
    if (Object.keys(query).length === 0) {
      if (libraryPlants) {
        setPlants(libraryPlants);
        setLoading(false);
      }
      return;
    }
    setLoading(true);
    let cancelled = false;
    getPlants(query as Parameters<typeof getPlants>[0])
      .then((result) => { if (!cancelled) setPlants(result); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [effectiveFilters, libraryPlants]);

  // ── Expanded plant detail ────────────────────────────────────────────
  const [expandedPlant, setExpandedPlant] = useState<number | null>(null);
  const [plantCalendar, setPlantCalendar] = useState<PlantCalendar | null>(null);
  const [calendarLoading, setCalendarLoading] = useState(false);

  const [varieties, setVarieties] = useState<Variety[]>([]);
  const [varietiesLoading, setVarietiesLoading] = useState(false);
  const [showDesertRecommendedOnly, setShowDesertRecommendedOnly] = useState(false);
  const [varietySortBy, setVarietySortBy] = useState<VarietySortOption>('desert_rating');

  // "Your History" is personal — only fetched for logged-in users.
  const [plantTips, setPlantTips] = useState<string[]>([]);
  const [tipsLoading, setTipsLoading] = useState(false);

  const [plantDetails, setPlantDetails] = useState<PlantDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsTab, setDetailsTab] = useState<'overview' | 'details'>('overview');

  const [planterCompat, setPlanterCompat] = useState<PlanterCompat[]>([]);

  // Cross-reference data: which beds/trays/ground areas grow this plant
  // (personal garden data — only fetched for logged-in users).
  const [plantBeds, setPlantBeds] = useState<BedCrossRef[]>([]);
  const [plantTrays, setPlantTrays] = useState<TrayCrossRef[]>([]);
  const [plantGroundPlants, setPlantGroundPlants] = useState<GroundCrossRef[]>([]);
  const [crossRefLoading, setCrossRefLoading] = useState(false);

  const filteredVarieties = useMemo(
    () => filterAndSortVarieties(varieties, varietySortBy, showDesertRecommendedOnly),
    [varieties, varietySortBy, showDesertRecommendedOnly],
  );

  const handleExpand = useCallback(async (plantId: number) => {
    if (expandedPlant === plantId) {
      setExpandedPlant(null);
      return;
    }
    setExpandedPlant(plantId);
    setDetailsTab('overview');
    setCalendarLoading(true);
    setVarietiesLoading(true);
    setDetailsLoading(true);
    if (isAuthenticated) setTipsLoading(true);

    // All detail requests run in parallel (previously a serial waterfall).
    const results = await Promise.allSettled([
      getPlantCalendar(plantId),
      getPlantVarieties(plantId),
      getPlantDetails(plantId),
      getPlantCompatiblePlanters(plantId),
      isAuthenticated ? getPlantTips(plantId) : Promise.resolve(null),
    ]);
    const [calResult, varietiesResult, detailsResult, compatResult, tipsResult] = results;

    setPlantCalendar(calResult.status === 'fulfilled' ? calResult.value : null);
    setCalendarLoading(false);

    setVarieties(varietiesResult.status === 'fulfilled' ? (varietiesResult.value.varieties || []) : []);
    setVarietiesLoading(false);

    setPlantDetails(detailsResult.status === 'fulfilled' ? detailsResult.value : null);
    setDetailsLoading(false);

    setPlanterCompat(compatResult.status === 'fulfilled' ? (compatResult.value.compatibilities || []) : []);

    if (isAuthenticated) {
      setPlantTips(tipsResult.status === 'fulfilled' && tipsResult.value ? (tipsResult.value.tips || []) : []);
      setTipsLoading(false);
    }
  }, [expandedPlant, isAuthenticated]);

  // Auto-expand highlighted plant from URL param
  useEffect(() => {
    if (highlightPlantId && !loading && plants.length > 0) {
      const exists = plants.find((p) => p.id === highlightPlantId);
      if (exists) {
        handleExpand(highlightPlantId);
        setTimeout(() => {
          const el = document.getElementById(`plant-card-${highlightPlantId}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 200);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightPlantId, loading, plants.length]);

  // Load bed/tray/ground cross-references for the expanded plant
  useEffect(() => {
    if (!isAuthenticated || expandedPlant === null) {
      setPlantBeds([]);
      setPlantTrays([]);
      setPlantGroundPlants([]);
      return;
    }
    let cancelled = false;
    setCrossRefLoading(true);
    Promise.allSettled([getBeds(), getTrays(), getGroundPlants()]).then(async ([bedsResult, traysResult, groundResult]) => {
      const bedCrossRefs: BedCrossRef[] = [];
      const trayCrossRefs: TrayCrossRef[] = [];
      const groundCrossRefs: GroundCrossRef[] = [];

      if (bedsResult.status === 'fulfilled' && Array.isArray(bedsResult.value)) {
        const bedGridPromises = bedsResult.value.map(async (bed: { id: number; name: string }) => {
          try {
            const grid = await getBedGrid(bed.id);
            let count = 0;
            const rows = grid.grid || [];
            for (const row of rows) {
              for (const cell of row) {
                if (cell && cell.plant_id === expandedPlant) count++;
              }
            }
            if (count > 0) bedCrossRefs.push({ bed_id: bed.id, bed_name: bed.name, count });
          } catch { /* grid unavailable — skip */ }
        });
        await Promise.allSettled(bedGridPromises);
      }

      if (traysResult.status === 'fulfilled' && Array.isArray(traysResult.value)) {
        const trayGridPromises = traysResult.value.map(async (tray: { id: number; name: string }) => {
          try {
            const grid = await getTrayGrid(tray.id);
            let count = 0;
            const cells = grid.cells || [];
            for (const row of (grid.grid || [])) {
              for (const cell of row) {
                if (cell && cell.plant_id === expandedPlant && cell.status !== 'empty') count++;
              }
            }
            for (const cell of cells) {
              if (cell && cell.plant_id === expandedPlant && cell.status !== 'empty') count++;
            }
            if (count > 0) trayCrossRefs.push({ tray_id: tray.id, tray_name: tray.name, count });
          } catch { /* grid unavailable — skip */ }
        });
        await Promise.allSettled(trayGridPromises);
      }

      // Ground plants cross-reference
      if (groundResult.status === 'fulfilled' && Array.isArray(groundResult.value)) {
        const areaCounts: Record<string, number> = {};
        for (const gp of groundResult.value) {
          if (gp.plant_id === expandedPlant && gp.status !== 'removed') {
            const area = gp.area_name || 'Unassigned area';
            areaCounts[area] = (areaCounts[area] || 0) + 1;
          }
        }
        for (const [area_name, count] of Object.entries(areaCounts)) {
          groundCrossRefs.push({ area_name, count });
        }
      }

      if (!cancelled) {
        setPlantBeds(bedCrossRefs);
        setPlantTrays(trayCrossRefs);
        setPlantGroundPlants(groundCrossRefs);
        setCrossRefLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [expandedPlant, isAuthenticated]);

  return {
    isAuthenticated,
    // list + stats
    plants,
    loading,
    stats,
    // filters
    filters,
    updateFilters,
    clearFilters,
    activeFilterCount,
    supportActiveCount,
    traitActiveCount,
    // companion finder
    allPlantNames,
    companionData,
    companionCardClass,
    // expand
    expandedPlant,
    handleExpand,
    detailsTab,
    setDetailsTab,
    // detail panels
    plantCalendar,
    calendarLoading,
    varieties,
    varietiesLoading,
    filteredVarieties,
    showDesertRecommendedOnly,
    setShowDesertRecommendedOnly,
    varietySortBy,
    setVarietySortBy,
    plantTips,
    tipsLoading,
    plantDetails,
    detailsLoading,
    planterCompat,
    // personal cross-references
    plantBeds,
    plantTrays,
    plantGroundPlants,
    crossRefLoading,
  };
}
