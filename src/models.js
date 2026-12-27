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
