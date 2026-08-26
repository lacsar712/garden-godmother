'use client';

/**
 * Plant-library logic module.
 *
 * All of the non-visual behaviour for the /plants page lives here so the page
 * component only has to render and wire user actions to this hook:
 *   - filter state + the compilation of that state into getPlants() params
 *   - active-filter counting and "clear all"
 *   - a single source of truth for the full plant list (used for both the
 *     companion typeahead names and the companion/antagonist derived data),
 *     replacing the two duplicate getPlants({}) calls the page used to make
 *   - expand orchestration, firing the per-plant detail requests in parallel
 *     instead of as a serial waterfall
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getPlants,
  getPlantStats,
  getPlantCalendar,
  getPlantVarieties,
  getPlantTips,
  getPlantDetails,
  getPlantCompatiblePlanters,
  getBeds,
  getTrays,
  getTrayGrid,
  getBedGrid,
  getGroundPlants,
} from './api';
import { useAuth } from './auth-context';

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

export interface BedCrossRef { bed_id: number; bed_name: string; count: number }
export interface TrayCrossRef { tray_id: number; tray_name: string; count: number }
export interface GroundCrossRef { area_name: string; count: number }

export function usePlantsLibrary() {
  const { user } = useAuth();
  // Only logged-in users can see/act on their own garden data (planters, trays,
  // ground plants, planning). Anonymous visitors get the read-only library.
  const canManage = !!user;

  const [plants, setPlants] = useState<Plant[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<PlantStatsData | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [seasonFilter, setSeasonFilter] = useState('all');
  const [sunFilter, setSunFilter] = useState('all');
  const [waterFilter, setWaterFilter] = useState('all');
  const [heatFilter, setHeatFilter] = useState('all');
  const [desertHardyOnly, setDesertHardyOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('name');
  const [plantableNow, setPlantableNow] = useState(false);
  const [growthHabitFilter, setGrowthHabitFilter] = useState('all');
  const [needsTrellis, setNeedsTrellis] = useState(false);
  const [needsCage, setNeedsCage] = useState(false);
  const [needsStaking, setNeedsStaking] = useState(false);
  const [noSupport, setNoSupport] = useState(false);
  const [edibleOnly, setEdibleOnly] = useState(false);
  const [pollinatorFriendly, setPollinatorFriendly] = useState(false);
  const [droughtTolerant, setDroughtTolerant] = useState(false);
  const [deerResistant, setDeerResistant] = useState(false);
  const [nitrogenFixer, setNitrogenFixer] = useState(false);
  const [spacingFilter, setSpacingFilter] = useState('all');
  const [maturityFilter, setMaturityFilter] = useState('all');
  const [companionOfPlant, setCompanionOfPlant] = useState('');

  // Debounced search
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Compile the current UI state into the getPlants() query params. Kept as a
  // pure function of the filter state so it can be reused/tested in isolation.
  const buildPlantParams = useCallback((): Parameters<typeof getPlants>[0] => {
    const params: Record<string, string | number | boolean> = {};
    if (categoryFilter !== 'all') params.category = categoryFilter;
    if (seasonFilter !== 'all') params.season = seasonFilter;
    if (sunFilter !== 'all') params.sun = sunFilter;
    if (waterFilter !== 'all') params.water = waterFilter;

    const effectiveHeat = desertHardyOnly ? 'high' : heatFilter !== 'all' ? heatFilter : undefined;
    if (effectiveHeat) params.heat_tolerance = effectiveHeat;

    if (debouncedSearch) params.search = debouncedSearch;
    if (sortBy !== 'name') params.sort = sortBy;
    if (companionOfPlant) params.companion_of = companionOfPlant;
    if (plantableNow) params.plantable_now = true;
    if (growthHabitFilter !== 'all') params.growth_habit = growthHabitFilter;
    if (needsTrellis) params.needs_trellis = true;
    if (needsCage) params.needs_cage = true;
    if (needsStaking) params.needs_staking = true;
    if (noSupport) params.no_support = true;
    if (edibleOnly) params.edible = true;
    if (pollinatorFriendly) params.pollinator = true;
    if (droughtTolerant) params.drought_tolerant = true;
    if (deerResistant) params.deer_resistant = true;
    if (nitrogenFixer) params.nitrogen_fixer = true;

    if (spacingFilter === 'compact') { params.spacing_max = 12; }
    else if (spacingFilter === 'medium') { params.spacing_min = 12; params.spacing_max = 24; }
    else if (spacingFilter === 'large') { params.spacing_min = 24; }

    if (maturityFilter === 'quick') { params.maturity_max = 45; }
    else if (maturityFilter === 'medium') { params.maturity_min = 45; params.maturity_max = 75; }
    else if (maturityFilter === 'long') { params.maturity_min = 75; }

    return params as Parameters<typeof getPlants>[0];
  }, [categoryFilter, seasonFilter, sunFilter, waterFilter, heatFilter, desertHardyOnly, debouncedSearch, sortBy, companionOfPlant, plantableNow, growthHabitFilter, needsTrellis, needsCage, needsStaking, noSupport, edibleOnly, pollinatorFriendly, droughtTolerant, deerResistant, nitrogenFixer, spacingFilter, maturityFilter]);

  // Fetch stats once on mount.
  useEffect(() => {
    getPlantStats().then(setStats).catch(() => {});
  }, []);

  // Fetch the filtered list whenever the compiled params change.
  useEffect(() => {
    setLoading(true);
    getPlants(buildPlantParams())
      .then(setPlants)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [buildPlantParams]);

  // Single source of truth for the full plant list. This one fetch backs both
  // the companion typeahead's name list and the companion/antagonist styling
  // data — previously these were two separate getPlants({}) requests.
  const [allPlants, setAllPlants] = useState<Plant[]>([]);
  useEffect(() => {
    getPlants({}).then((all: Plant[]) => setAllPlants(all)).catch(() => {});
  }, []);

  const allPlantNames = useMemo(
    () => allPlants.map((p) => p.name).sort(),
    [allPlants],
  );

  const companionData = useMemo(() => {
    if (!companionOfPlant) return null;
    const p = allPlants.find((pl) => pl.name.toLowerCase() === companionOfPlant.toLowerCase());
    return p ? { companions: p.companions || [], antagonists: p.antagonists || [] } : null;
  }, [companionOfPlant, allPlants]);

  // Active-filter counting -------------------------------------------------
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (categoryFilter !== 'all') count++;
    if (seasonFilter !== 'all') count++;
    if (sunFilter !== 'all') count++;
    if (waterFilter !== 'all') count++;
    if (heatFilter !== 'all') count++;
    if (desertHardyOnly) count++;
    if (debouncedSearch) count++;
    if (sortBy !== 'name') count++;
    if (companionOfPlant) count++;
    if (plantableNow) count++;
    if (growthHabitFilter !== 'all') count++;
    if (needsTrellis) count++;
    if (needsCage) count++;
    if (needsStaking) count++;
    if (noSupport) count++;
    if (edibleOnly) count++;
    if (pollinatorFriendly) count++;
    if (droughtTolerant) count++;
    if (deerResistant) count++;
    if (nitrogenFixer) count++;
    if (spacingFilter !== 'all') count++;
    if (maturityFilter !== 'all') count++;
    return count;
  }, [categoryFilter, seasonFilter, sunFilter, waterFilter, heatFilter, desertHardyOnly, debouncedSearch, sortBy, companionOfPlant, plantableNow, growthHabitFilter, needsTrellis, needsCage, needsStaking, noSupport, edibleOnly, pollinatorFriendly, droughtTolerant, deerResistant, nitrogenFixer, spacingFilter, maturityFilter]);

  const supportActiveCount = useMemo(() => {
    let c = 0;
    if (needsTrellis) c++;
    if (needsCage) c++;
    if (needsStaking) c++;
    if (noSupport) c++;
    return c;
  }, [needsTrellis, needsCage, needsStaking, noSupport]);

  const traitActiveCount = useMemo(() => {
    let c = 0;
    if (edibleOnly) c++;
    if (pollinatorFriendly) c++;
    if (droughtTolerant) c++;
    if (deerResistant) c++;
    if (nitrogenFixer) c++;
    return c;
  }, [edibleOnly, pollinatorFriendly, droughtTolerant, deerResistant, nitrogenFixer]);

  const clearAllFilters = useCallback(() => {
    setSearchQuery('');
    setCategoryFilter('all');
    setSeasonFilter('all');
    setSunFilter('all');
    setWaterFilter('all');
    setHeatFilter('all');
    setDesertHardyOnly(false);
    setSortBy('name');
    setCompanionOfPlant('');
    setPlantableNow(false);
    setGrowthHabitFilter('all');
    setNeedsTrellis(false);
    setNeedsCage(false);
    setNeedsStaking(false);
    setNoSupport(false);
    setEdibleOnly(false);
    setPollinatorFriendly(false);
    setDroughtTolerant(false);
    setDeerResistant(false);
    setNitrogenFixer(false);
    setSpacingFilter('all');
    setMaturityFilter('all');
  }, []);

  const getCompanionStyle = useCallback((plantName: string) => {
    if (!companionData) return '';
    const name = plantName.toLowerCase();
    if (companionData.companions.map((c) => c.toLowerCase()).includes(name)) {
      return 'ring-2 ring-green-400 dark:ring-green-500';
    }
    if (companionData.antagonists.map((a) => a.toLowerCase()).includes(name)) {
      return 'opacity-40 grayscale';
    }
    return '';
  }, [companionData]);

  // Expand orchestration ---------------------------------------------------
  const [expandedPlant, setExpandedPlant] = useState<number | null>(null);
  const [plantCalendar, setPlantCalendar] = useState<PlantCalendar | null>(null);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [varieties, setVarieties] = useState<Variety[]>([]);
  const [varietiesLoading, setVarietiesLoading] = useState(false);
  const [plantTips, setPlantTips] = useState<string[]>([]);
  const [tipsLoading, setTipsLoading] = useState(false);
  const [plantDetails, setPlantDetails] = useState<PlantDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [planterCompat, setPlanterCompat] = useState<{ form_factor: string; compatibility: string; notes: string }[]>([]);

  const handleExpand = useCallback((plantId: number) => {
    if (expandedPlant === plantId) {
      setExpandedPlant(null);
      return;
    }
    setExpandedPlant(plantId);
    setCalendarLoading(true);
    setVarietiesLoading(true);
    setDetailsLoading(true);
    setTipsLoading(true);

    // Fire every per-plant read-only request in parallel rather than awaiting
    // them one after another (the old serial waterfall). Each settles and
    // updates its own slice of state independently.
    getPlantCalendar(plantId)
      .then((cal) => setPlantCalendar(cal))
      .catch(() => setPlantCalendar(null))
      .finally(() => setCalendarLoading(false));

    getPlantVarieties(plantId)
      .then((data) => setVarieties(data.varieties || []))
      .catch(() => setVarieties([]))
      .finally(() => setVarietiesLoading(false));

    // "Your History" tips are personal to the logged-in user; anonymous
    // visitors have none, so skip that request entirely for them.
    if (canManage) {
      getPlantTips(plantId)
        .then((data) => setPlantTips(data.tips || []))
        .catch(() => setPlantTips([]))
        .finally(() => setTipsLoading(false));
    } else {
      setPlantTips([]);
      setTipsLoading(false);
    }

    getPlantDetails(plantId)
      .then((det) => setPlantDetails(det))
      .catch(() => setPlantDetails(null))
      .finally(() => setDetailsLoading(false));

    getPlantCompatiblePlanters(plantId)
      .then((compat) => setPlanterCompat(compat.compatibilities || []))
      .catch(() => setPlanterCompat([]));
  }, [expandedPlant, canManage]);

  // Cross-references (which of the user's own beds/trays/ground contain this
  // plant). This is logged-in-only data, so we skip it entirely for anonymous
  // visitors — those endpoints require a session and would bounce to /login.
  const [plantBeds, setPlantBeds] = useState<BedCrossRef[]>([]);
  const [plantTrays, setPlantTrays] = useState<TrayCrossRef[]>([]);
  const [plantGroundPlants, setPlantGroundPlants] = useState<GroundCrossRef[]>([]);
  const [crossRefLoading, setCrossRefLoading] = useState(false);

  useEffect(() => {
    if (expandedPlant === null || !canManage) {
      setPlantBeds([]);
      setPlantTrays([]);
      setPlantGroundPlants([]);
      return;
    }
    setCrossRefLoading(true);
    Promise.allSettled([getBeds(), getTrays(), getGroundPlants()]).then(async ([bedsResult, traysResult, groundResult]) => {
      const bedCrossRefs: BedCrossRef[] = [];
      const trayCrossRefs: TrayCrossRef[] = [];
      const groundCrossRefs: GroundCrossRef[] = [];

      if (bedsResult.status === 'fulfilled' && Array.isArray(bedsResult.value)) {
        const bedGridPromises = bedsResult.value.map(async (bed: any) => {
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
          } catch {}
        });
        await Promise.allSettled(bedGridPromises);
      }

      if (traysResult.status === 'fulfilled' && Array.isArray(traysResult.value)) {
        const trayGridPromises = traysResult.value.map(async (tray: any) => {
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
          } catch {}
        });
        await Promise.allSettled(trayGridPromises);
      }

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

      setPlantBeds(bedCrossRefs);
      setPlantTrays(trayCrossRefs);
      setPlantGroundPlants(groundCrossRefs);
      setCrossRefLoading(false);
    });
  }, [expandedPlant, canManage]);

  return {
    // auth-derived
    canManage,
    // list data
    plants,
    loading,
    stats,
    allPlantNames,
    companionData,
    // filter state + setters
    searchQuery, setSearchQuery,
    categoryFilter, setCategoryFilter,
    seasonFilter, setSeasonFilter,
    sunFilter, setSunFilter,
    waterFilter, setWaterFilter,
    heatFilter, setHeatFilter,
    desertHardyOnly, setDesertHardyOnly,
    sortBy, setSortBy,
    plantableNow, setPlantableNow,
    growthHabitFilter, setGrowthHabitFilter,
    needsTrellis, setNeedsTrellis,
    needsCage, setNeedsCage,
    needsStaking, setNeedsStaking,
    noSupport, setNoSupport,
    edibleOnly, setEdibleOnly,
    pollinatorFriendly, setPollinatorFriendly,
    droughtTolerant, setDroughtTolerant,
    deerResistant, setDeerResistant,
    nitrogenFixer, setNitrogenFixer,
    spacingFilter, setSpacingFilter,
    maturityFilter, setMaturityFilter,
    companionOfPlant, setCompanionOfPlant,
    // derived filter helpers
    activeFilterCount,
    supportActiveCount,
    traitActiveCount,
    clearAllFilters,
    getCompanionStyle,
    // expand state + handler
    expandedPlant,
    handleExpand,
    plantCalendar, calendarLoading,
    varieties, varietiesLoading,
    plantTips, tipsLoading,
    plantDetails, detailsLoading,
    planterCompat,
    plantBeds, plantTrays, plantGroundPlants, crossRefLoading,
  };
}
