// Pure logic for the /plants library page: filter state, query compilation,
// companion-derived data, variety filtering, and cross-reference loading.
// Kept free of React so it stays independently testable and the page
// component only handles rendering and wiring user actions to these helpers.
import {
  getPlants,
  getBeds,
  getTrays,
  getBedGrid,
  getTrayGrid,
  getGroundPlants,
} from '../api';

// ── Types ────────────────────────────────────────────────────────────────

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

export interface CompanionData {
  companions: string[];
  antagonists: string[];
}

export interface PlantCrossRefs {
  beds: { bed_id: number; bed_name: string; count: number }[];
  trays: { tray_id: number; tray_name: string; count: number }[];
  ground: { area_name: string; count: number }[];
}

export const EMPTY_CROSS_REFS: PlantCrossRefs = { beds: [], trays: [], ground: [] };

// ── Filter state ─────────────────────────────────────────────────────────

export interface PlantFilters {
  search: string;
  category: string;
  season: string;
  sun: string;
  water: string;
  heat: string;
  desertHardyOnly: boolean;
  sortBy: SortOption;
  plantableNow: boolean;
  growthHabit: string;
  needsTrellis: boolean;
  needsCage: boolean;
  needsStaking: boolean;
  noSupport: boolean;
  edibleOnly: boolean;
  pollinatorFriendly: boolean;
  droughtTolerant: boolean;
  deerResistant: boolean;
  nitrogenFixer: boolean;
  spacing: string;
  maturity: string;
  companionOf: string;
}

export const DEFAULT_FILTERS: PlantFilters = {
  search: '',
  category: 'all',
  season: 'all',
  sun: 'all',
  water: 'all',
  heat: 'all',
  desertHardyOnly: false,
  sortBy: 'name',
  plantableNow: false,
  growthHabit: 'all',
  needsTrellis: false,
  needsCage: false,
  needsStaking: false,
  noSupport: false,
  edibleOnly: false,
  pollinatorFriendly: false,
  droughtTolerant: false,
  deerResistant: false,
  nitrogenFixer: false,
  spacing: 'all',
  maturity: 'all',
  companionOf: '',
};

export type PlantQueryParams = NonNullable<Parameters<typeof getPlants>[0]>;

/** Compile UI filter state into getPlants query parameters. */
export function buildPlantQueryParams(filters: PlantFilters, debouncedSearch: string): PlantQueryParams {
  const params: PlantQueryParams = {};
  if (filters.category !== 'all') params.category = filters.category;
  if (filters.season !== 'all') params.season = filters.season;
  if (filters.sun !== 'all') params.sun = filters.sun;
  if (filters.water !== 'all') params.water = filters.water;

  const effectiveHeat = filters.desertHardyOnly ? 'high' : filters.heat !== 'all' ? filters.heat : undefined;
  if (effectiveHeat) params.heat_tolerance = effectiveHeat;

  if (debouncedSearch) params.search = debouncedSearch;
  if (filters.sortBy !== 'name') params.sort = filters.sortBy;
  if (filters.companionOf) params.companion_of = filters.companionOf;
  if (filters.plantableNow) params.plantable_now = true;
  if (filters.growthHabit !== 'all') params.growth_habit = filters.growthHabit;
  if (filters.needsTrellis) params.needs_trellis = true;
  if (filters.needsCage) params.needs_cage = true;
  if (filters.needsStaking) params.needs_staking = true;
  if (filters.noSupport) params.no_support = true;
  if (filters.edibleOnly) params.edible = true;
  if (filters.pollinatorFriendly) params.pollinator = true;
  if (filters.droughtTolerant) params.drought_tolerant = true;
  if (filters.deerResistant) params.deer_resistant = true;
  if (filters.nitrogenFixer) params.nitrogen_fixer = true;

  // Spacing filter
  if (filters.spacing === 'compact') { params.spacing_max = 12; }
  else if (filters.spacing === 'medium') { params.spacing_min = 12; params.spacing_max = 24; }
  else if (filters.spacing === 'large') { params.spacing_min = 24; }

  // Maturity filter
  if (filters.maturity === 'quick') { params.maturity_max = 45; }
  else if (filters.maturity === 'medium') { params.maturity_min = 45; params.maturity_max = 75; }
  else if (filters.maturity === 'long') { params.maturity_min = 75; }

  return params;
}

/** An empty query means "all plants" — the cached full list can be reused. */
export function isEmptyPlantQuery(params: PlantQueryParams): boolean {
  return Object.keys(params).length === 0;
}

/** Total active-filter count shown on the filter badge and clear button. */
export function countActiveFilters(filters: PlantFilters, debouncedSearch: string): number {
  let count = 0;
  if (filters.category !== 'all') count++;
  if (filters.season !== 'all') count++;
  if (filters.sun !== 'all') count++;
  if (filters.water !== 'all') count++;
  if (filters.heat !== 'all') count++;
  if (filters.desertHardyOnly) count++;
  if (debouncedSearch) count++;
  if (filters.sortBy !== 'name') count++;
  if (filters.companionOf) count++;
  if (filters.plantableNow) count++;
  if (filters.growthHabit !== 'all') count++;
  if (filters.needsTrellis) count++;
  if (filters.needsCage) count++;
  if (filters.needsStaking) count++;
  if (filters.noSupport) count++;
  if (filters.edibleOnly) count++;
  if (filters.pollinatorFriendly) count++;
  if (filters.droughtTolerant) count++;
  if (filters.deerResistant) count++;
  if (filters.nitrogenFixer) count++;
  if (filters.spacing !== 'all') count++;
  if (filters.maturity !== 'all') count++;
  return count;
}

export function countSupportFilters(filters: PlantFilters): number {
  let c = 0;
  if (filters.needsTrellis) c++;
  if (filters.needsCage) c++;
  if (filters.needsStaking) c++;
  if (filters.noSupport) c++;
  return c;
}

export function countTraitFilters(filters: PlantFilters): number {
  let c = 0;
  if (filters.edibleOnly) c++;
  if (filters.pollinatorFriendly) c++;
  if (filters.droughtTolerant) c++;
  if (filters.deerResistant) c++;
  if (filters.nitrogenFixer) c++;
  return c;
}

// ── Companion-derived data ───────────────────────────────────────────────

/** Look up the selected plant's companions/antagonists from the full plant list. */
export function findCompanionData(allPlants: Plant[] | null, companionOf: string): CompanionData | null {
  if (!companionOf || !allPlants) return null;
  const p = allPlants.find((pl) => pl.name.toLowerCase() === companionOf.toLowerCase());
  if (!p) return null;
  return { companions: p.companions || [], antagonists: p.antagonists || [] };
}

/** Card styling when a companion target is selected (ring = friend, grey = foe). */
export function getCompanionRingClass(plantName: string, companionData: CompanionData | null): string {
  if (!companionData) return '';
  if (companionData.companions.map((c) => c.toLowerCase()).includes(plantName.toLowerCase())) {
    return 'ring-2 ring-green-400 dark:ring-green-500';
  }
  if (companionData.antagonists.map((a) => a.toLowerCase()).includes(plantName.toLowerCase())) {
    return 'opacity-40 grayscale';
  }
  return '';
}

// ── Varieties ────────────────────────────────────────────────────────────

export function filterAndSortVarieties(
  varieties: Variety[],
  desertRecommendedOnly: boolean,
  sortBy: VarietySortOption,
): Variety[] {
  let result = [...varieties];
  if (desertRecommendedOnly) {
    result = result.filter((v) => v.desert_rating >= 4);
  }
  result.sort((a, b) => {
    if (sortBy === 'desert_rating') return (b.desert_rating || 0) - (a.desert_rating || 0);
    if (sortBy === 'maturity') return (a.days_to_maturity_min || 999) - (b.days_to_maturity_min || 999);
    return a.name.localeCompare(b.name);
  });
  return result;
}

// ── Cross-references (requires login: beds / trays / ground plants) ──────

/** Find where a plant is currently growing across beds, trays, and ground areas. */
export async function loadPlantCrossRefs(plantId: number): Promise<PlantCrossRefs> {
  const refs: PlantCrossRefs = { beds: [], trays: [], ground: [] };
  const [bedsResult, traysResult, groundResult] = await Promise.allSettled([
    getBeds(),
    getTrays(),
    getGroundPlants(),
  ]);

  if (bedsResult.status === 'fulfilled' && Array.isArray(bedsResult.value)) {
    const bedGridPromises = bedsResult.value.map(async (bed: { id: number; name: string }) => {
      try {
        const grid = await getBedGrid(bed.id);
        let count = 0;
        const rows = grid.grid || [];
        for (const row of rows) {
          for (const cell of row) {
            if (cell && cell.plant_id === plantId) count++;
          }
        }
        if (count > 0) refs.beds.push({ bed_id: bed.id, bed_name: bed.name, count });
      } catch {}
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
            if (cell && cell.plant_id === plantId && cell.status !== 'empty') count++;
          }
        }
        for (const cell of cells) {
          if (cell && cell.plant_id === plantId && cell.status !== 'empty') count++;
        }
        if (count > 0) refs.trays.push({ tray_id: tray.id, tray_name: tray.name, count });
      } catch {}
    });
    await Promise.allSettled(trayGridPromises);
  }

  if (groundResult.status === 'fulfilled' && Array.isArray(groundResult.value)) {
    const areaCounts: Record<string, number> = {};
    for (const gp of groundResult.value) {
      if (gp.plant_id === plantId && gp.status !== 'removed') {
        const area = gp.area_name || 'Unassigned area';
        areaCounts[area] = (areaCounts[area] || 0) + 1;
      }
    }
    for (const [area_name, count] of Object.entries(areaCounts)) {
      refs.ground.push({ area_name, count });
    }
  }

  return refs;
}
