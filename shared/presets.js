// Demo presets. "flip" comes from a grid search (see README): every true
// effect is positive, yet static TWFE is negative.
export const PRESETS = {
  default: { neverShare: 0.3, spread: 3, firstCohort: 3, jump: 1.0, growth: 0.3, noise: 0.5, seed: 7 },
  flip: { neverShare: 0.1, spread: 3, firstCohort: 2, jump: 0.25, growth: 1.0, noise: 0.5, seed: 7 },
};
