// Weights are kg everywhere internally (the Hevy API is always kg); units only affect display and rounding choices.
export const LB = 0.45359237;
/** A number, or a label like "1.25 kg", with the language's decimal separator. */
export const decimal = (x, lang = 'en') => (lang === 'pt' ? String(x).replace('.', ',') : String(x));
export const toDisplay = (kg, unit) => (unit === 'lb' ? kg / LB : kg);

/** Format a kg value for display: lb rounds to the nearest 0.5, kg to 2 decimals. null -> bodyweight. Portuguese uses a decimal comma. */
export function fmtWeight(kg, unit = 'kg', lang = 'en') {
  if (kg == null) return 'BW';
  const v = toDisplay(kg, unit);
  return decimal(unit === 'lb' ? Math.round(v * 2) / 2 : Math.round(v * 100) / 100, lang);
}

/** Rounding increments offered in the UI, as [label, kg]. */
export const stepChoices = (unit) => (unit === 'lb'
  ? [['1.25 lb', 1.25 * LB], ['2.5 lb', 2.5 * LB], ['5 lb', 5 * LB], ['10 lb', 10 * LB]]
  : [['1 kg', 1], ['1.25 kg', 1.25], ['2.5 kg', 2.5], ['5 kg', 5]]);
