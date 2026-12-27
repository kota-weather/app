// Also read by the daily scripts, so this file stays free of everything that only a browser or the build understands.
// Separate models with worldwide data. The Dutch, Danish and Norwegian feeds are left out on purpose:
// outside their own region they return ECMWF's numbers, which would count one model several times.
export const MODELS = [
  'ecmwf_ifs025',
  'ecmwf_aifs025_single',
  'gfs_seamless',
  'ncep_aigfs025',
  'icon_seamless',
  'meteofrance_seamless',
  'ukmo_seamless',
  'gem_seamless',
  'jma_seamless',
  'cma_grapes_global',
];

// The middle value, or null when there is none.
export function median(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}
