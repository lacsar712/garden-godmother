// Pure logic for the Plant Library page: types, filter state, query
// compilation, filter counts and companion/variety derived data.
// This module holds no React state and performs no fetching — the page
// component only renders and wires user actions to these helpers.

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

export interface CompanionData {
  companions: string[];
  antagonists: string[];
}

export interface BedCrossRef {
  bed_id: number;
  bed_name: string;
  count: number;
}

export interface TrayCrossRef {
  tray_id: number;
  tray_name: string;
  count: number;
}

export interface GroundCrossRef {
  area_name: string;
  count: number;
}

export interface PlanterCompat {
  form_factor: string;
  compatibility: string;
  notes: string;
}

export type SortOption = 'name' | 'maturity' | 'heat' | 'water';

export const sortLabels: Record<SortOption, string> = {
  name: 'Name A-Z',
  maturity: 'Fastest Harvest',
  heat: 'Best for Desert',
  water: 'Least Water',
};

export type VarietySortOption = 'name' | 'desert_rating' | 'maturity';

// All filter UI state for the library page.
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

export function createDefaultFilters(): PlantFilters {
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

// Compile the UI filter state into getPlants() query parameters.
// Parameter names mirror the GET /api/plants query contract.
export function buildPlantQuery(f: PlantFilters): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {};
  if (f.categoryFilter !== 'all') params.category = f.categoryFilter;
  if (f.seasonFilter !== 'all') params.season = f.seasonFilter;
  if (f.sunFilter !== 'all') params.sun = f.sunFilter;
  if (f.waterFilter !== 'all') params.water = f.waterFilter;

  const effectiveHeat = f.desertHardyOnly ? 'high' : f.heatFilter !== 'all' ? f.heatFilter : undefined;
  if (effectiveHeat) params.heat_tolerance = effectiveHeat;

  if (f.searchQuery) params.search = f.searchQuery;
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

  return params;
}

// Number of active filters, used for the "Clear All Filters (n)" badge.
export function countActiveFilters(f: PlantFilters): number {
  let count = 0;
  if (f.categoryFilter !== 'all') count++;
  if (f.seasonFilter !== 'all') count++;
  if (f.sunFilter !== 'all') count++;
  if (f.waterFilter !== 'all') count++;
  if (f.heatFilter !== 'all') count++;
  if (f.desertHardyOnly) count++;
  if (f.searchQuery) count++;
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

export function countSupportFilters(f: PlantFilters): number {
  let c = 0;
  if (f.needsTrellis) c++;
  if (f.needsCage) c++;
  if (f.needsStaking) c++;
  if (f.noSupport) c++;
  return c;
}

export function countTraitFilters(f: PlantFilters): number {
  let c = 0;
  if (f.edibleOnly) c++;
  if (f.pollinatorFriendly) c++;
  if (f.droughtTolerant) c++;
  if (f.deerResistant) c++;
  if (f.nitrogenFixer) c++;
  return c;
}

// Find the companion/antagonist lists for the plant selected in the
// "Companion With" filter, using the already-loaded full plant list.
export function findCompanionData(allPlants: Plant[], companionOfPlant: string): CompanionData | null {
  if (!companionOfPlant) return null;
  const p = allPlants.find((pl) => pl.name.toLowerCase() === companionOfPlant.toLowerCase());
  if (!p) return null;
  return { companions: p.companions ?? [], antagonists: p.antagonists ?? [] };
}

// Card styling while a companion filter is active: green ring for companions,
// dimmed/grayscale for antagonists.
export function getCompanionCardClass(data: CompanionData | null, plantName: string): string {
  if (!data) return '';
  const name = plantName.toLowerCase();
  if (data.companions.some((c) => c.toLowerCase() === name)) {
    return 'ring-2 ring-green-400 dark:ring-green-500';
  }
  if (data.antagonists.some((a) => a.toLowerCase() === name)) {
    return 'opacity-40 grayscale';
  }
  return '';
}

// Varieties panel: optional "desert recommended" toggle + sorting.
export function filterAndSortVarieties(
  varieties: Variety[],
  sortBy: VarietySortOption,
  desertRecommendedOnly: boolean,
): Variety[] {
  const result = desertRecommendedOnly
    ? varieties.filter((v) => v.desert_rating >= 4)
    : [...varieties];
  result.sort((a, b) => {
    if (sortBy === 'desert_rating') return (b.desert_rating || 0) - (a.desert_rating || 0);
    if (sortBy === 'maturity') return (a.days_to_maturity_min || 999) - (b.days_to_maturity_min || 999);
    return a.name.localeCompare(b.name);
  });
  return result;
}
