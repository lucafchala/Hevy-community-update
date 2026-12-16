// Shared shapes (JSDoc only, no runtime code). They mirror the Hevy public API objects we use.
// Editors pick these up: /** @param {import('./types.js').Exercise[]} exercises */

/** @typedef {{ type: 'warmup'|'normal'|'failure'|'dropset', weight_kg?: number|null, reps?: number|null,
 *   rep_range?: {start:number,end:number}|null, distance_meters?: number|null, duration_seconds?: number|null,
 *   custom_metric?: number|null, index?: number, rpe?: number|null }} Set */
/** @typedef {{ exercise_template_id: string, title?: string, superset_id?: number|null, rest_seconds?: number|null,
 *   notes?: string|null, sets: Set[] }} Exercise */
/** @typedef {{ id?: string, title?: string, description?: string, start_time: string, exercises: Exercise[] }} Workout */
/** @typedef {{ title: string, folder_id?: number|null, notes?: string|null, exercises: Exercise[] }} Routine */
/** @typedef {'strength'|'moderate'|'high'} Zone */
/** @typedef {'light'|'standard'|'deep'|'custom'} PresetKey */
/** @typedef {{ due: boolean, score: number, preset: PresetKey|null, reasons: string[], typicalBlock?: number,
 *   reasonItems: ({code: string} & Record<string, number>)[], deloadWeeks: number[], weeksSince?: number, weightStep: number, weightSteps: Record<string, number>, zones: Record<string, Zone> }} Analysis */
export {};
