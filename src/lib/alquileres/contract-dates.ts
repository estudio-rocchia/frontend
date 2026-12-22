import { addYears } from "@/lib/alquileres/deposito-plan";

/** Primer día del mes (ISO). */
export function firstDayOfMonthIso(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

/**
 * Opción B (arranque operativo): cobranza desde el mes actual.
 * Las fechas legales del contrato van en notas.
 */
export function defaultOperationalContractDates(asOf = new Date()): {
  fechaInicio: string;
  fechaFin: string;
} {
  const fechaInicio = firstDayOfMonthIso(asOf);
  return { fechaInicio, fechaFin: addYears(fechaInicio, 2) };
}

/** Mes desde el cual se proyectan cuotas (contratos legacy con `cobranzaDesde` en DB). */
export function billingPeriodStartIso(contrato: {
  fechaInicio: string;
  cobranzaDesde?: string | null;
}): string {
  const desde = contrato.cobranzaDesde?.trim();
  if (desde && desde > contrato.fechaInicio) {
    return desde;
  }
  return contrato.fechaInicio;
}

export function cobranzaDesdeForApi(cobranzaDesde: string): string | null | undefined {
  const trimmed = cobranzaDesde.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed;
}

/** `null` = válido (campo vacío); string = mensaje de error. */
export function validateCobranzaDesdeForm(
  fechaInicio: string,
  fechaFin: string,
  cobranzaDesde: string,
): string | null {
  const trimmed = cobranzaDesde.trim();
  if (!trimmed) {
    return null;
  }
  if (!fechaInicio || !fechaFin) {
    return "Completá primero las fechas de inicio y fin del contrato.";
  }
  if (trimmed < fechaInicio) {
    return "La fecha operativa no puede ser anterior al inicio del contrato.";
  }
  if (trimmed > fechaFin) {
    return "La fecha operativa no puede ser posterior al fin del contrato.";
  }
  return null;
}

export function cobranzaDesdeDiffersFromInicio(
  fechaInicio: string,
  cobranzaDesde?: string | null,
): boolean {
  const desde = cobranzaDesde?.trim();
  return Boolean(desde && desde !== fechaInicio);
}
