'use client';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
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
  getGroundPlants,
  getPlantCompatiblePlanters,
} from '../api';
import { useAuth } from '../auth-context';

// ── Types ──────────────────────────────────────────────────────────────────

export interface Plant {
  id: number;
  name: string;
  category: string;
  subcategory: string;
  days_to_maturity_min: number;
  days_to_maturity_max: number;
  sun: string;
  water: string;
  heat_tolerance: string;
  spacing_inches: number;
  notes: string;
  desert_seasons: string[];
  companions?: string[];
  antagonists?: string[];
}

export interface CalendarEvent {
  type: string;
  start: string;
  end: string;
  label: string;
}

export interface PlantCalendar {
  plant: string;
  year: number;
  events: CalendarEvent[];
  days_to_maturity: string;
}

export interface PlantStatsData {
  total: number;
  by_category: Record<string, number>;
  by_season: Record<string, number>;
  by_heat_tolerance: Record<string, number>;
  by_sun: Record<string, number>;
}

export interface Variety {
  id: number;
  plant_id: number;
  name: string;
  description: string;
  days_to_maturity_min: number | null;
  days_to_maturity_max: number | null;
  heat_tolerance: string | null;
  disease_resistance: string | null;
  flavor_profile: string | null;
  size: string | null;
  color: string | null;
  growth_habit: string | null;
  desert_rating: number;
  desert_notes: string | null;
  source: string | null;
}

export interface PlantDetails {
  plant_id: number;
  enriched: boolean;
  data_quality_score: number;
  is_harvestable?: number;
  success_state?: string;
  success_description?: string;
  scientific_name?: string;
  family?: string;
  genus?: string;
  common_names?: string[];
  usda_zones?: string[];
  min_soil_temp_f?: number;
  max_soil_temp_f?: number;
  ph_min?: number;
  ph_max?: number;
  soil_type?: string;
  mature_height_inches?: number;
  mature_spread_inches?: number;
  growth_rate?: string;
  growth_habit?: string;
  root_depth?: string;
  needs_trellis?: number;
  needs_cage?: number;
  needs_staking?: number;
  support_notes?: string;
  nitrogen_fixer?: number;
  heavy_feeder?: number;
  light_feeder?: number;
  preferred_amendments?: string[];
  soil_prep_notes?: string;
  water_inches_per_week?: number;
  drought_tolerant?: number;
  mulch_recommended?: number;
  edible_parts?: string[];
  culinary_uses?: string[];
  flavor_profile?: string;
  nutritional_highlights?: string;
  common_pests?: string[];
  common_diseases?: string[];
  organic_pest_solutions?: string[];
  disease_resistance?: string;
  pollination_type?: string;
  attracts_pollinators?: number;
  attracts_beneficial_insects?: number;
  deer_resistant?: number;
  succession_planting_interval_days?: number;
  good_cover_crop?: number;
  rotation_group?: string;
  plant_before?: string[];
  plant_after?: string[];
  seed_sources?: { name: string; url: string }[];
}

export type SortOption = 'name' | 'maturity' | 'heat' | 'water';
export type VarietySortOption = 'name' | 'desert_rating' | 'maturity';

export const sortLabels: Record<SortOption, string> = {
  name: 'Name A-Z',
  maturity: 'Fastest Harvest',
  heat: 'Best for Desert',
  water: 'Least Water',
};

// ── Filter state ───────────────────────────────────────────────────────────

export interface PlantFilters {
  searchQuery: string;
  categoryFilter: string;
  seasonFilter: string;
  sunFilter: string;
  waterFilter: string;
  heatFilter: string;
  desertHardyOnly: boolean;
  sortBy: SortOption;
  plantableNow: boolean;
  growthHabitFilter: string;
  needsTrellis: boolean;
  needsCage: boolean;
  needsStaking: boolean;
  noSupport: boolean;
  edibleOnly: boolean;
  pollinatorFriendly: boolean;
  droughtTolerant: boolean;
  deerResistant: boolean;
  nitrogenFixer: boolean;
  spacingFilter: string;
  maturityFilter: string;
  companionOfPlant: string;
}

export function createInitialFilters(): PlantFilters {
  return {
    searchQuery: '',
    categoryFilter: 'all',
    seasonFilter: 'all',
    sunFilter: 'all',
    waterFilter: 'all',
    heatFilter: 'all',
    desertHardyOnly: false,
    sortBy: 'name',
    plantableNow: false,
    growthHabitFilter: 'all',
    needsTrellis: false,
    needsCage: false,
    needsStaking: false,
    noSupport: false,
    edibleOnly: false,
    pollinatorFriendly: false,
    droughtTolerant: false,
    deerResistant: false,
    nitrogenFixer: false,
    spacingFilter: 'all',
    maturityFilter: 'all',
    companionOfPlant: '',
  };
}

/** Count how many filter controls are currently active (for the badge). */
export function countActiveFilters(f: PlantFilters, debouncedSearch: string): number {
  let count = 0;
  if (f.categoryFilter !== 'all') count++;
  if (f.seasonFilter !== 'all') count++;
  if (f.sunFilter !== 'all') count++;
  if (f.waterFilter !== 'all') count++;
  if (f.heatFilter !== 'all') count++;
  if (f.desertHardyOnly) count++;
  if (debouncedSearch) count++;
  if (f.sortBy !== 'name') count++;
  if (f.companionOfPlant) count++;
  if (f.plantableNow) count++;
  if (f.growthHabitFilter !== 'all') count++;
  if (f.needsTrellis) count++;
  if (f.needsCage) count++;
  if (f.needsStaking) count++;
  if (f.noSupport) count++;
  if (f.edibleOnly) count++;
  if (f.pollinatorFriendly) count++;
  if (f.droughtTolerant) count++;
  if (f.deerResistant) count++;
  if (f.nitrogenFixer) count++;
  if (f.spacingFilter !== 'all') count++;
  if (f.maturityFilter !== 'all') count++;
  return count;
}

/** Compile the UI filter state into the params object expected by getPlants. */
export function buildPlantParams(f: PlantFilters, debouncedSearch: string): Parameters<typeof getPlants>[0] {
  const params: Record<string, string | number | boolean> = {};
  if (f.categoryFilter !== 'all') params.category = f.categoryFilter;
  if (f.seasonFilter !== 'all') params.season = f.seasonFilter;
  if (f.sunFilter !== 'all') params.sun = f.sunFilter;
  if (f.waterFilter !== 'all') params.water = f.waterFilter;

  const effectiveHeat = f.desertHardyOnly ? 'high' : f.heatFilter !== 'all' ? f.heatFilter : undefined;
  if (effectiveHeat) params.heat_tolerance = effectiveHeat;

  if (debouncedSearch) params.search = debouncedSearch;
  if (f.sortBy !== 'name') params.sort = f.sortBy;
  if (f.companionOfPlant) params.companion_of = f.companionOfPlant;
  if (f.plantableNow) params.plantable_now = true;
  if (f.growthHabitFilter !== 'all') params.growth_habit = f.growthHabitFilter;
  if (f.needsTrellis) params.needs_trellis = true;
  if (f.needsCage) params.needs_cage = true;
  if (f.needsStaking) params.needs_staking = true;
  if (f.noSupport) params.no_support = true;
  if (f.edibleOnly) params.edible = true;
  if (f.pollinatorFriendly) params.pollinator = true;
  if (f.droughtTolerant) params.drought_tolerant = true;
  if (f.deerResistant) params.deer_resistant = true;
  if (f.nitrogenFixer) params.nitrogen_fixer = true;

  if (f.spacingFilter === 'compact') { params.spacing_max = 12; }
  else if (f.spacingFilter === 'medium') { params.spacing_min = 12; params.spacing_max = 24; }
  else if (f.spacingFilter === 'large') { params.spacing_min = 24; }

  if (f.maturityFilter === 'quick') { params.maturity_max = 45; }
  else if (f.maturityFilter === 'medium') { params.maturity_min = 45; params.maturity_max = 75; }
  else if (f.maturityFilter === 'long') { params.maturity_min = 75; }

  return params as Parameters<typeof getPlants>[0];
}

interface CompanionData {
  companions: string[];
  antagonists: string[];
}

/** Derive the companion/antagonist lists for the selected "companion of" plant. */
export function deriveCompanionData(
  allPlants: Plant[],
  companionOfPlant: string,
): CompanionData | null {
  if (!companionOfPlant) return null;
  const p = allPlants.find(
    (pl) => pl.name.toLowerCase() === companionOfPlant.toLowerCase(),
  );
  if (!p) return null;
  return { companions: p.companions || [], antagonists: p.antagonists || [] };
}

/** Tailwind ring/opacity classes for a card based on companion relationship. */
export function getCompanionStyle(
  companionData: CompanionData | null,
  plantName: string,
): string {
  if (!companionData) return '';
  const target = plantName.toLowerCase();
  if (companionData.companions.map((c) => c.toLowerCase()).includes(target)) {
    return 'ring-2 ring-green-400 dark:ring-green-500';
  }
  if (companionData.antagonists.map((a) => a.toLowerCase()).includes(target)) {
    return 'opacity-40 grayscale';
  }
  return '';
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function usePlantsLibrary() {
  const { user } = useAuth();
  const isAuthenticated = !!user;

  const [filters, setFilters] = useState<PlantFilters>(createInitialFilters);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [plants, setPlants] = useState<Plant[]>([]);
  const [allPlants, setAllPlants] = useState<Plant[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<PlantStatsData | null>(null);

  const [expandedPlant, setExpandedPlant] = useState<number | null>(null);
  const [plantCalendar, setPlantCalendar] = useState<PlantCalendar | null>(null);
  const [calendarLoading, setCalendarLoading] = useState(false);

  const [varieties, setVarieties] = useState<Variety[]>([]);
  const [varietiesLoading, setVarietiesLoading] = useState(false);
  const [showDesertRecommendedOnly, setShowDesertRecommendedOnly] = useState(false);
  const [varietySortBy, setVarietySortBy] = useState<VarietySortOption>('desert_rating');

  const [plantTips, setPlantTips] = useState<string[]>([]);
  const [tipsLoading, setTipsLoading] = useState(false);

  const [plantDetails, setPlantDetails] = useState<PlantDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsTab, setDetailsTab] = useState<'overview' | 'details'>('overview');

  const [planterCompat, setPlanterCompat] = useState<
    { form_factor: string; compatibility: string; notes: string }[]
  >([]);

  const [plantBeds, setPlantBeds] = useState<{ bed_id: number; bed_name: string; count: number }[]>([]);
  const [plantTrays, setPlantTrays] = useState<{ tray_id: number; tray_name: string; count: number }[]>([]);
  const [plantGroundPlants, setPlantGroundPlants] = useState<{ area_name: string; count: number }[]>([]);
  const [crossRefLoading, setCrossRefLoading] = useState(false);

  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [showFilters, setShowFilters] = useState(false);

  const plantsRequestId = useRef(0);

  // Debounce the search input.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.searchQuery), 300);
    return () => clearTimeout(timer);
  }, [filters.searchQuery]);

  // Fetch stats once on mount.
  useEffect(() => {
    getPlantStats().then(setStats).catch(() => {});
  }, []);

  const params = useMemo(
    () => buildPlantParams(filters, debouncedSearch),
    [filters, debouncedSearch],
  );

  // Single source of truth for the plant list. On mount params is empty (no
  // filters), so the first request is getPlants({}) and its result is reused to
  // populate the companion-finder typeahead cache — no duplicate request. A
  // monotonic request id guards against out-of-order responses.
  useEffect(() => {
    const requestId = ++plantsRequestId.current;
    setLoading(true);
    getPlants(params)
      .then((data) => {
        if (requestId !== plantsRequestId.current) return;
        setPlants(data as Plant[]);
        if (requestId === 1) {
          setAllPlants(data as Plant[]);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (requestId === plantsRequestId.current) setLoading(false);
      });
  }, [params]);

  const allPlantNames = useMemo(
    () => allPlants.map((p) => p.name).sort(),
    [allPlants],
  );

  const companionData = useMemo(
    () => deriveCompanionData(allPlants, filters.companionOfPlant),
    [allPlants, filters.companionOfPlant],
  );

  const activeFilterCount = useMemo(
    () => countActiveFilters(filters, debouncedSearch),
    [filters, debouncedSearch],
  );

  const supportActiveCount = useMemo(() => {
    let c = 0;
    if (filters.needsTrellis) c++;
    if (filters.needsCage) c++;
    if (filters.needsStaking) c++;
    if (filters.noSupport) c++;
    return c;
  }, [filters.needsTrellis, filters.needsCage, filters.needsStaking, filters.noSupport]);

  const traitActiveCount = useMemo(() => {
    let c = 0;
    if (filters.edibleOnly) c++;
    if (filters.pollinatorFriendly) c++;
    if (filters.droughtTolerant) c++;
    if (filters.deerResistant) c++;
    if (filters.nitrogenFixer) c++;
    return c;
  }, [filters.edibleOnly, filters.pollinatorFriendly, filters.droughtTolerant, filters.deerResistant, filters.nitrogenFixer]);

  const clearAllFilters = useCallback(() => {
    setFilters(createInitialFilters());
  }, []);

  const updateFilter = useCallback(<K extends keyof PlantFilters>(key: K, value: PlantFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleExpand = useCallback(
    async (plantId: number) => {
      if (expandedPlant === plantId) {
        setExpandedPlant(null);
        return;
      }
      setExpandedPlant(plantId);
      setDetailsTab('overview');
      setCalendarLoading(true);
      setVarietiesLoading(true);
      setTipsLoading(true);
      setDetailsLoading(true);

      // Fire all detail requests in parallel instead of sequentially.
      const results = await Promise.allSettled([
        getPlantCalendar(plantId),
        getPlantVarieties(plantId),
        isAuthenticated
          ? getPlantTips(plantId)
          : Promise.resolve({ tips: [] }),
        getPlantDetails(plantId),
        getPlantCompatiblePlanters(plantId),
      ]);

      const [calRes, varRes, tipsRes, detRes, compatRes] = results;
      setPlantCalendar(calRes.status === 'fulfilled' ? calRes.value : null);
      setVarieties(varRes.status === 'fulfilled' ? varRes.value.varieties || [] : []);
      setPlantTips(tipsRes.status === 'fulfilled' ? tipsRes.value.tips || [] : []);
      setPlantDetails(detRes.status === 'fulfilled' ? detRes.value : null);
      setPlanterCompat(
        compatRes.status === 'fulfilled' ? compatRes.value.compatibilities || [] : [],
      );

      setCalendarLoading(false);
      setVarietiesLoading(false);
      setTipsLoading(false);
      setDetailsLoading(false);
    },
    [expandedPlant, isAuthenticated],
  );

  // Cross-reference data is personal garden data — only load when signed in.
  useEffect(() => {
    if (expandedPlant === null) {
      setPlantBeds([]);
      setPlantTrays([]);
      setPlantGroundPlants([]);
      return;
    }
    if (!isAuthenticated) {
      setPlantBeds([]);
      setPlantTrays([]);
      setPlantGroundPlants([]);
      return;
    }
    let cancelled = false;
    setCrossRefLoading(true);
    Promise.allSettled([getBeds(), getTrays(), getGroundPlants()]).then(
      async ([bedsResult, traysResult, groundResult]) => {
        const bedCrossRefs: { bed_id: number; bed_name: string; count: number }[] = [];
        const trayCrossRefs: { tray_id: number; tray_name: string; count: number }[] = [];
        const groundCrossRefs: { area_name: string; count: number }[] = [];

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
            } catch {
              /* ignore individual grid failures */
            }
          });
          await Promise.allSettled(bedGridPromises);
        }

        if (traysResult.status === 'fulfilled' && Array.isArray(traysResult.value)) {
          const trayGridPromises = traysResult.value.map(async (tray: { id: number; name: string }) => {
            try {
              const grid = await getTrayGrid(tray.id);
              let count = 0;
              const cells = grid.cells || [];
              for (const row of grid.grid || []) {
                for (const cell of row) {
                  if (cell && cell.plant_id === expandedPlant && cell.status !== 'empty') count++;
                }
              }
              for (const cell of cells) {
                if (cell && cell.plant_id === expandedPlant && cell.status !== 'empty') count++;
              }
              if (count > 0) trayCrossRefs.push({ tray_id: tray.id, tray_name: tray.name, count });
            } catch {
              /* ignore individual grid failures */
            }
          });
          await Promise.allSettled(trayGridPromises);
        }

        if (groundResult.status === 'fulfilled' && Array.isArray(groundResult.value)) {
          const areaCounts: Record<string, number> = {};
          for (const gp of groundResult.value as { plant_id: number; status: string; area_name?: string }[]) {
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
      },
    );
    return () => {
      cancelled = true;
    };
  }, [expandedPlant, isAuthenticated]);

  const filteredVarieties = useMemo(() => {
    let result = [...varieties];
    if (showDesertRecommendedOnly) {
      result = result.filter((v) => v.desert_rating >= 4);
    }
    result.sort((a, b) => {
      if (varietySortBy === 'desert_rating') return (b.desert_rating || 0) - (a.desert_rating || 0);
      if (varietySortBy === 'maturity') return (a.days_to_maturity_min || 999) - (b.days_to_maturity_min || 999);
      return a.name.localeCompare(b.name);
    });
    return result;
  }, [varieties, showDesertRecommendedOnly, varietySortBy]);

  return {
    // filter state
    filters,
    updateFilter,
    clearAllFilters,
    activeFilterCount,
    supportActiveCount,
    traitActiveCount,
    debouncedSearch,
    // data
    plants,
    loading,
    stats,
    allPlantNames,
    companionData,
    // expansion
    expandedPlant,
    handleExpand,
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
    detailsTab,
    setDetailsTab,
    planterCompat,
    // cross-references
    plantBeds,
    plantTrays,
    plantGroundPlants,
    crossRefLoading,
    isAuthenticated,
    // UI state
    viewMode,
    setViewMode,
    showFilters,
    setShowFilters,
  };
}
