import type { ContratoDetail, CuotaDetail } from "@/lib/api/types";
import { formatMonthYear } from "@/lib/format";
import { resolveCuotaDueDateForContrato } from "@/lib/mappers/cuotas";
import {
  addMonthsToIsoDate,
  adjustmentFechaBase,
  contratoSupportsIndexAdjustment,
} from "@/lib/rental-adjustment";

export type AdjustActionState = {
  visible: boolean;
  enabled: boolean;
  disabledReason: string | null;
  unpaidCyclePeriods: string[];
  adjustmentDue: boolean;
};

function periodFromIsoDate(iso: string): { anioPeriodo: number; mesPeriodo: number } {
  const [year, month] = iso.split("-");
  return { anioPeriodo: Number(year), mesPeriodo: Number(month) };
}

function addMonth(anioPeriodo: number, mesPeriodo: number): { anioPeriodo: number; mesPeriodo: number } {
  if (mesPeriodo === 12) return { anioPeriodo: anioPeriodo + 1, mesPeriodo: 1 };
  return { anioPeriodo, mesPeriodo: mesPeriodo + 1 };
}

function periodKey(anioPeriodo: number, mesPeriodo: number): string {
  return `${anioPeriodo}-${mesPeriodo}`;
}

function saldoPendiente(cuota: CuotaDetail): number {
  const total = Number.parseFloat(cuota.saldoTotal ?? "0");
  if (Number.isFinite(total)) return total;
  const debido = Number.parseFloat(cuota.montoDebido ?? "0");
  const pagado = Number.parseFloat(cuota.montoPagado ?? "0");
  return Math.max(0, debido - pagado);
}

export function listAdjustmentCyclePeriods(
  contrato: ContratoDetail,
  fechaBase: string,
): Array<{ anioPeriodo: number; mesPeriodo: number }> {
  const freq = contrato.frecuenciaAjusteMeses;
  if (freq == null || freq < 1) return [];

  let cursor = periodFromIsoDate(fechaBase);
  const periods: Array<{ anioPeriodo: number; mesPeriodo: number }> = [];
  for (let index = 0; index < freq; index += 1) {
    if (
      resolveCuotaDueDateForContrato(cursor.anioPeriodo, cursor.mesPeriodo, contrato) === null
    ) {
      break;
    }
    periods.push(cursor);
    cursor = addMonth(cursor.anioPeriodo, cursor.mesPeriodo);
  }
  return periods;
}

export function findUnpaidAdjustmentCyclePeriods(
  contrato: ContratoDetail,
  cuotas: CuotaDetail[],
  ultimoAjusteEn?: string | null,
): string[] {
  const fechaBase = adjustmentFechaBase(contrato, ultimoAjusteEn);
  const periods = listAdjustmentCyclePeriods(contrato, fechaBase);
  const byPeriod = new Map(
    cuotas.map((cuota) => [periodKey(cuota.anioPeriodo, cuota.mesPeriodo), cuota]),
  );

  const unpaid: string[] = [];
  for (const period of periods) {
    const cuota = byPeriod.get(periodKey(period.anioPeriodo, period.mesPeriodo));
    if (!cuota || saldoPendiente(cuota) > 0.004) {
      unpaid.push(formatMonthYear(period.anioPeriodo, period.mesPeriodo));
    }
  }
  return unpaid;
}

export function isContractualAdjustmentDue(
  contrato: ContratoDetail,
  ultimoAjusteEn?: string | null,
  asOfDate: string = new Date().toISOString().slice(0, 10),
): boolean {
  if (!contratoSupportsIndexAdjustment(contrato)) return false;
  const fechaBase = adjustmentFechaBase(contrato, ultimoAjusteEn);
  const freq = contrato.frecuenciaAjusteMeses ?? 0;
  if (freq < 1) return false;
  const nextDue = addMonthsToIsoDate(fechaBase, freq);
  return nextDue <= asOfDate;
}

function unpaidCycleDisabledReason(periods: string[]): string {
  if (periods.length === 1) {
    return `Cobrá la cuota de ${periods[0]} del ciclo actual antes de ajustar.`;
  }
  if (periods.length <= 3) {
    return `Cobrá las cuotas de ${periods.join(", ")} antes de ajustar.`;
  }
  return `Hay ${periods.length} cuotas del ciclo sin cobrar. Registrá los cobros en la pestaña Cobranzas.`;
}

export function resolveAdjustActionState(input: {
  contrato: ContratoDetail | null;
  cuotas: CuotaDetail[];
  daysUntilContractEnd: number;
}): AdjustActionState {
  const { contrato, cuotas, daysUntilContractEnd } = input;
  const empty: AdjustActionState = {
    visible: false,
    enabled: false,
    disabledReason: null,
    unpaidCyclePeriods: [],
    adjustmentDue: false,
  };
  if (!contrato || contrato.estado !== "active") return empty;
  if (!contratoSupportsIndexAdjustment(contrato)) return empty;

  const needsRenewal = daysUntilContractEnd <= 30;
  const adjustmentDue = isContractualAdjustmentDue(contrato, contrato.ultimoAjusteEn);
  const unpaidCyclePeriods = findUnpaidAdjustmentCyclePeriods(
    contrato,
    cuotas,
    contrato.ultimoAjusteEn,
  );
  const unpaidAnyCuota = cuotas.some((cuota) => saldoPendiente(cuota) > 0.004);
  const cyclePaid = unpaidCyclePeriods.length === 0 && !unpaidAnyCuota;

  let disabledReason: string | null = null;
  if (needsRenewal) {
    disabledReason = "El contrato vence pronto. Usá Renovar en lugar de ajustar.";
  } else if (!cyclePaid) {
    disabledReason =
      unpaidCyclePeriods.length > 0
        ? unpaidCycleDisabledReason(unpaidCyclePeriods)
        : "Hay cuotas sin cobrar. Registrá los cobros en la pestaña Cobranzas antes de ajustar.";
  } else if (!adjustmentDue) {
    const fechaBase = adjustmentFechaBase(contrato, contrato.ultimoAjusteEn);
    const freq = contrato.frecuenciaAjusteMeses ?? 12;
    const nextDue = periodFromIsoDate(addMonthsToIsoDate(fechaBase, freq));
    const nextLabel = formatMonthYear(nextDue.anioPeriodo, nextDue.mesPeriodo);
    disabledReason = `Todavía no corresponde el ajuste. El próximo vence a partir de ${nextLabel}.`;
  }

  const enabled = !needsRenewal && cyclePaid && adjustmentDue;

  return {
    visible: true,
    enabled,
    disabledReason,
    unpaidCyclePeriods,
    adjustmentDue,
  };
}
