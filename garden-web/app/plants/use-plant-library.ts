'use client';

// State and data-fetching for the /plants library page.
// The page component renders and forwards user actions here; all fetch
// orchestration (single full-list fetch reused for names + companion data,
// filter-driven list loading, parallel expanded-detail loading) lives here.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getPlants,
  getPlantStats,
  getPlantCalendar,
  getPlantVarieties,
  getPlantTips,
  getPlantDetails,
  getPlantCompatiblePlanters,
} from '../api';
import {
  DEFAULT_FILTERS,
  EMPTY_CROSS_REFS,
  buildPlantQueryParams,
  countActiveFilters,
  countSupportFilters,
  countTraitFilters,
  findCompanionData,
  isEmptyPlantQuery,
  loadPlantCrossRefs,
  type Plant,
  type PlantCalendar,
  type PlantCrossRefs,
  type PlantDetails,
  type PlantFilters,
  type PlantStatsData,
  type Variety,
} from './plants-logic';

export interface ExpandedPlantData {
  plantCalendar: PlantCalendar | null;
  calendarLoading: boolean;
  varieties: Variety[];
  varietiesLoading: boolean;
  plantTips: string[];
  tipsLoading: boolean;
  plantDetails: PlantDetails | null;
  detailsLoading: boolean;
  planterCompat: { form_factor: string; compatibility: string; notes: string }[];
}

const EMPTY_EXPANDED: ExpandedPlantData = {
  plantCalendar: null,
  calendarLoading: false,
  varieties: [],
  varietiesLoading: false,
  plantTips: [],
  tipsLoading: false,
  plantDetails: null,
  detailsLoading: false,
  planterCompat: [],
};

export function usePlantLibrary(isAuthenticated: boolean, highlightPlantId: number | null) {
  // ── Filters ──
  const [filters, setFilters] = useState<PlantFilters>(DEFAULT_FILTERS);
  const setFilter = <K extends keyof PlantFilters>(key: K, value: PlantFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };
  const clearAllFilters = () => setFilters(DEFAULT_FILTERS);

  // Debounced search
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.search), 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const queryParams = useMemo(
    () => buildPlantQueryParams(filters, debouncedSearch),
    [filters, debouncedSearch],
  );
  // Stable content key — the fetch effect only re-runs when the compiled
  // params actually change (typing in the search box alone must not refetch).
  const queryKey = JSON.stringify(queryParams);
  const activeFilterCount = useMemo(
    () => countActiveFilters(filters, debouncedSearch),
    [filters, debouncedSearch],
  );
  const supportActiveCount = useMemo(() => countSupportFilters(filters), [filters]);
  const traitActiveCount = useMemo(() => countTraitFilters(filters), [filters]);

  // ── Stats (filter badge counts) ──
  const [stats, setStats] = useState<PlantStatsData | null>(null);
  useEffect(() => {
    getPlantStats().then(setStats).catch(() => {});
  }, []);

  // ── Full plant list: fetched once, reused for the default view,
  //    the companion typeahead names, and companion/antagonist lookups.
  //    (Replaces the previous three separate getPlants({}) calls.) ──
  const [allPlants, setAllPlants] = useState<Plant[] | null>(null);
  useEffect(() => {
    getPlants({}).then(setAllPlants).catch(() => setAllPlants([]));
  }, []);

  const allPlantNames = useMemo(
    () => (allPlants ?? []).map((p) => p.name).sort(),
    [allPlants],
  );
  const companionData = useMemo(
    () => findCompanionData(allPlants, filters.companionOf),
    [allPlants, filters.companionOf],
  );

  // ── Filtered plant list ──
  const [plants, setPlants] = useState<Plant[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    // Default view (no filters) reuses the already-fetched full list
    if (isEmptyPlantQuery(queryParams)) {
      if (allPlants !== null) {
        setPlants(allPlants);
        setLoading(false);
      }
      return;
    }
    let cancelled = false;
    setLoading(true);
    getPlants(queryParams)
      .then((data) => { if (!cancelled) setPlants(data); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, allPlants]);

  // ── Expanded plant detail ──
  const [expandedPlant, setExpandedPlant] = useState<number | null>(null);
  const [expandedData, setExpandedData] = useState<ExpandedPlantData>(EMPTY_EXPANDED);
  const expandRequestRef = useRef(0);

  const handleExpand = (plantId: number) => {
    if (expandedPlant === plantId) {
      setExpandedPlant(null);
      return;
    }
    setExpandedPlant(plantId);
    const requestId = ++expandRequestRef.current;
    setExpandedData({
      ...EMPTY_EXPANDED,
      calendarLoading: true,
      varietiesLoading: true,
      detailsLoading: true,
      tipsLoading: isAuthenticated,
    });

    // All detail requests fire in parallel (previously a serial waterfall).
    // History tips are user-specific — skipped entirely when logged out.
    const tipsPromise = isAuthenticated
      ? getPlantTips(plantId)
      : Promise.resolve(null);
    Promise.allSettled([
      getPlantCalendar(plantId),
      getPlantVarieties(plantId),
      tipsPromise,
      getPlantDetails(plantId),
      getPlantCompatiblePlanters(plantId),
    ]).then(([cal, varieties, tips, details, compat]) => {
      if (expandRequestRef.current !== requestId) return; // stale expand
      setExpandedData({
        plantCalendar: cal.status === 'fulfilled' ? cal.value : null,
        calendarLoading: false,
        varieties: varieties.status === 'fulfilled' ? varieties.value.varieties || [] : [],
        varietiesLoading: false,
        plantTips: tips.status === 'fulfilled' && tips.value ? tips.value.tips || [] : [],
        tipsLoading: false,
        plantDetails: details.status === 'fulfilled' ? details.value : null,
        detailsLoading: false,
        planterCompat: compat.status === 'fulfilled' ? compat.value.compatibilities || [] : [],
      });
    });
  };

  // ── Cross-references (beds / trays / ground plants — login required) ──
  const [crossRefs, setCrossRefs] = useState<PlantCrossRefs>(EMPTY_CROSS_REFS);
  const [crossRefLoading, setCrossRefLoading] = useState(false);
  useEffect(() => {
    if (expandedPlant === null || !isAuthenticated) {
      setCrossRefs(EMPTY_CROSS_REFS);
      setCrossRefLoading(false);
      return;
    }
    let cancelled = false;
    setCrossRefLoading(true);
    loadPlantCrossRefs(expandedPlant).then((refs) => {
      if (cancelled) return;
      setCrossRefs(refs);
      setCrossRefLoading(false);
    });
    return () => { cancelled = true; };
  }, [expandedPlant, isAuthenticated]);

  // ── Auto-expand highlighted plant from URL param ──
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

  return {
    filters,
    setFilter,
    clearAllFilters,
    activeFilterCount,
    supportActiveCount,
    traitActiveCount,
    stats,
    plants,
    loading,
    allPlantNames,
    companionData,
    expandedPlant,
    expandedData,
    handleExpand,
    crossRefs,
    crossRefLoading,
  };
}
