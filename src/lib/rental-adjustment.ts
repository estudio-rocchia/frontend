import type { ContratoDetail } from "@/lib/api/types";

export {
  ADJUSTMENT_INDICES,
  ADJUSTMENT_INDEX_CHIP_OPTIONS,
  PUBLISHED_ADJUSTMENT_INDICES,
  adjustmentIndexFromCatalogCode,
  adjustmentIndexLabel,
  catalogCodeFromAdjustmentIndex,
  indiceCodeFromContrato,
  isAgreedAdjustmentContrato,
  isPublishedAdjustmentIndex,
  resolveTipoIndiceItem,
} from "@/lib/rental-adjustment-index";

export const FRECUENCIAS_AJUSTE = [3, 4, 6, 12] as const;
export const FRECUENCIA_AJUSTE_MIN_MESES = 1;
export const FRECUENCIA_AJUSTE_MAX_MESES = 24;

export function isPresetFrecuenciaAjuste(meses: number): boolean {
  return (FRECUENCIAS_AJUSTE as readonly number[]).includes(meses);
}

/** Entero 1–24 que no es una opción fija del selector (3, 4, 6, 12). */
export function isCustomFrecuenciaAjusteMeses(meses: number): boolean {
  return (
    Number.isInteger(meses) &&
    meses >= FRECUENCIA_AJUSTE_MIN_MESES &&
    meses <= FRECUENCIA_AJUSTE_MAX_MESES &&
    !isPresetFrecuenciaAjuste(meses)
  );
}

export function formatFrecuenciaAjusteLabel(meses: number): string {
  if (meses === 1) return "Mensual";
  return `Cada ${meses} meses`;
}

export function parseFrecuenciaAjusteMeses(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) return null;
  const n = Number.parseInt(trimmed, 10);
  if (n < FRECUENCIA_AJUSTE_MIN_MESES || n > FRECUENCIA_AJUSTE_MAX_MESES) return null;
  return n;
}

export type MonthYear = { mes: number; anio: number };

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Same calendar rule as backend `wholeMonthsBetween` (day-aware month count). */
export function addMonthsToIsoDate(iso: string, months: number): string {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  const date = new Date(year, month - 1, day);
  date.setMonth(date.getMonth() + months);
  const outYear = date.getFullYear();
  const outMonth = date.getMonth() + 1;
  const outDay = date.getDate();
  return `${outYear}-${String(outMonth).padStart(2, "0")}-${String(outDay).padStart(2, "0")}`;
}

export function adjustmentFechaBase(
  contrato: ContratoDetail,
  ultimoAjusteEn?: string | null,
): string {
  return ultimoAjusteEn ?? contrato.fechaInicio;
}

/**
 * ISO date for an adjustment in the month chosen in the UI.
 * Uses the same day-of-month as the rent base (e.g. contract start on the 11th → adjust on the 11th).
 */
export function adjustmentDateForSelectedMonth(
  contrato: ContratoDetail,
  month: MonthYear,
  ultimoAjusteEn?: string | null,
): string {
  const fechaBase = adjustmentFechaBase(contrato, ultimoAjusteEn);
  const baseDay = Number(fechaBase.slice(8, 10));
  const day = Math.min(baseDay, lastDayOfMonth(month.anio, month.mes));
  return `${month.anio}-${String(month.mes).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function toIsoMonthStart(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

/**
 * Latest month with a published index value we can safely request.
 * INDEC/CAMARCO/BCRA usually publish with ~2 months lag.
 */
export function lastIndexMonthAsOf(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  d.setDate(1);
  d.setMonth(d.getMonth() - 2);
  return toIsoMonthStart(d);
}

/** Suggested index period (renewal: editable; adjustment: auto from contract). */
export function suggestedIndexPeriod(
  contrato: ContratoDetail,
  options?: { freqMonths?: number; anchorDate?: string },
): {
  fechaDesde: string;
  fechaHasta: string;
} {
  const today = new Date().toISOString().slice(0, 10);
  const refHasta = contrato.fechaFin <= today ? contrato.fechaFin : today;
  const fechaHasta = lastIndexMonthAsOf(refHasta);
  const freqMonths = options?.freqMonths ?? contrato.frecuenciaAjusteMeses ?? 12;

  const hasta = new Date(`${fechaHasta}T12:00:00`);
  const desde = new Date(hasta);
  desde.setMonth(desde.getMonth() - freqMonths);

  const anchor = new Date(`${options?.anchorDate ?? contrato.fechaInicio}T12:00:00`);
  anchor.setDate(1);
  const fechaDesde = toIsoMonthStart(desde < anchor ? anchor : desde);

  return { fechaDesde, fechaHasta };
}

/** Month when the current rent amount became effective. */
export function rentVigenteDesde(
  contrato: ContratoDetail,
  ultimoAjusteEn?: string | null,
): MonthYear {
  const anchorDate = ultimoAjusteEn ?? contrato.fechaInicio;
  const anchor = new Date(`${anchorDate}T12:00:00`);
  anchor.setDate(1);
  return fromIsoMonthDate(toIsoMonthStart(anchor));
}

export function addMonthsToMonthYear({ mes, anio }: MonthYear, months: number): MonthYear {
  const d = new Date(`${anio}-${String(mes).padStart(2, "0")}-01T12:00:00`);
  d.setMonth(d.getMonth() + months);
  return { mes: d.getMonth() + 1, anio: d.getFullYear() };
}

export function latestPublishedIndexMonth(asOfDate?: string): MonthYear {
  const ref = asOfDate ?? new Date().toISOString().slice(0, 10);
  return fromIsoMonthDate(lastIndexMonthAsOf(ref));
}

/** When the current adjustment period ends per contract (desde + frequency). */
export function contractualAdjustmentEnd(
  contrato: ContratoDetail,
  ultimoAjusteEn?: string | null,
): MonthYear {
  return fromIsoMonthDate(adjustmentRecordDate(contrato, ultimoAjusteEn));
}

export function contractualAdjustmentEndForDesde(
  contrato: ContratoDetail,
  desde: MonthYear,
): MonthYear {
  const freq = contrato.frecuenciaAjusteMeses ?? 12;
  return addMonthsToMonthYear(desde, freq);
}

/**
 * Default "hasta":
 * - Normal → fin del período contractual (desde + frecuencia), ej. oct/2026.
 * - Muy atrasado → último mes con índice publicado (conservador, ~2 meses de lag).
 *
 * No recortar al mes “publicado” si el fin contractual es posterior: eso elegía
 * agosto cuando el ajuste debía ser octubre y el backend lo rechazaba (regla 12 meses).
 */
export function defaultAdjustmentHastaForDesde(
  contrato: ContratoDetail,
  desde: MonthYear,
): MonthYear {
  const contractualEnd = contractualAdjustmentEndForDesde(contrato, desde);
  const maxPublished = latestPublishedIndexMonth();
  const endIso = toIsoMonthDate(contractualEnd);
  const maxIso = toIsoMonthDate(maxPublished);

  if (endIso < maxIso) {
    return maxPublished;
  }
  return contractualEnd;
}

export function defaultAdjustmentHasta(
  contrato: ContratoDetail,
  ultimoAjusteEn?: string | null,
): MonthYear {
  return defaultAdjustmentHastaForDesde(contrato, rentVigenteDesde(contrato, ultimoAjusteEn));
}

export function isAdjustmentOverdue(
  contrato: ContratoDetail,
  ultimoAjusteEn?: string | null,
): boolean {
  const contractualEnd = contractualAdjustmentEnd(contrato, ultimoAjusteEn);
  const maxPublished = latestPublishedIndexMonth();
  return toIsoMonthDate(contractualEnd) < toIsoMonthDate(maxPublished);
}

/**
 * Date stored when applying an adjustment: end of the contractual period being closed.
 * (Not "today" — so the next pending cycle follows the contract calendar.)
 */
export function adjustmentRecordDate(
  contrato: ContratoDetail,
  ultimoAjusteEn?: string | null,
): string {
  const fechaBase = adjustmentFechaBase(contrato, ultimoAjusteEn);
  const freq = contrato.frecuenciaAjusteMeses ?? 12;
  return addMonthsToIsoDate(fechaBase, freq);
}

/**
 * Default adjustment period: from when rent is vigente → vigente + frequency.
 */
export function defaultAdjustmentIndexPeriod(
  contrato: ContratoDetail,
  ultimoAjusteEn?: string | null,
): { fechaDesde: string; fechaHasta: string } {
  const desde = rentVigenteDesde(contrato, ultimoAjusteEn);
  const hasta = defaultAdjustmentHasta(contrato, ultimoAjusteEn);
  return {
    fechaDesde: toIsoMonthDate(desde),
    fechaHasta: toIsoMonthDate(hasta),
  };
}

export function vigenteDesdeLabel(ultimoAjusteEn?: string | null): string {
  return ultimoAjusteEn ? "Último ajuste" : "Inicio del contrato";
}

export function montoFromApi(value: string): string {
  const num = Number.parseFloat(value);
  if (!Number.isFinite(num) || num <= 0) return value;
  return String(Math.round(num));
}

export function toIsoMonthDate({ mes, anio }: MonthYear): string {
  return `${anio}-${String(mes).padStart(2, "0")}-01`;
}

export function fromIsoMonthDate(iso: string): MonthYear {
  const [anio, mes] = iso.split("-");
  return { mes: Number(mes), anio: Number(anio) };
}

export function defaultFrecuenciaAjuste(contrato: ContratoDetail): number {
  const freq = contrato.frecuenciaAjusteMeses ?? 12;
  if (freq >= 1 && freq <= 24) return freq;
  return 12;
}

/** @deprecated Usar presets + «Otro» en `FrecuenciaAjusteSelector`. */
export function frecuenciaOptions(_contrato: ContratoDetail): number[] {
  return [...FRECUENCIAS_AJUSTE];
}

export function suggestedIndexMonthPeriod(
  contrato: ContratoDetail,
  freqMonths: number,
  anchorDate?: string,
): { desde: MonthYear; hasta: MonthYear } {
  const suggested = suggestedIndexPeriod(contrato, { freqMonths, anchorDate });
  return {
    desde: fromIsoMonthDate(suggested.fechaDesde),
    hasta: fromIsoMonthDate(suggested.fechaHasta),
  };
}

export function defaultAdjustmentMonthPeriod(
  contrato: ContratoDetail,
  ultimoAjusteEn?: string | null,
): { desde: MonthYear; hasta: MonthYear } {
  const defaults = defaultAdjustmentIndexPeriod(contrato, ultimoAjusteEn);
  return {
    desde: fromIsoMonthDate(defaults.fechaDesde),
    hasta: fromIsoMonthDate(defaults.fechaHasta),
  };
}

export function indexYearRange(contrato: ContratoDetail): number[] {
  const start = new Date(`${contrato.fechaInicio}T12:00:00`).getFullYear();
  const end = new Date().getFullYear() + 1;
  const years: number[] = [];
  for (let y = start; y <= end; y++) years.push(y);
  return years;
}

export function contratoSupportsIndexAdjustment(contrato: {
  tipoIndiceId: number | null;
  frecuenciaAjusteMeses: number | null;
}): boolean {
  return contrato.tipoIndiceId !== null && contrato.frecuenciaAjusteMeses !== null;
}
