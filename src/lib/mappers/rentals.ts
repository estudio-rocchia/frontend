import type { AdjustmentIndex, ContractDetail } from "@/data/alquileres-contract-details";
import type { RentalFilterStatus, RentalRow } from "@/data/alquileres-rentals";
import type {
  ContratoDetail,
  ContratoListItem,
  ContratoRecord,
  ContratoOperativa,
  ContratoTableItem,
  CuotaDetail,
  DashboardResumen,
  InmuebleFichaPropietario,
  PeriodoServicioRecord,
  ServicioContratoRecord,
  ServiciosTableSummary,
} from "@/lib/api/types";
import {
  daysUntilDate,
  formatDateDisplay,
  formatGuarantorCount,
  formatMoney,
  formatMonthYear,
  personaDisplayName,
  propietarioRecordDisplayName,
} from "@/lib/format";
import { formatPorcentaje } from "@/lib/honorarios-admin";
import { cobranzaDesdeDiffersFromInicio } from "@/lib/alquileres/contract-dates";
import { formatFrecuenciaAjusteLabel } from "@/lib/rental-adjustment";
import { moraResumenFromContrato } from "@/lib/mora-punitoria";

function honorariosAdministracionResumen(propietarios: InmuebleFichaPropietario[]): string {
  if (propietarios.length === 0) {
    return `${formatPorcentaje(6)} del alquiler cobrado en liquidación (predeterminado)`;
  }
  const pcts = new Set(
    propietarios.map((row) => formatPorcentaje(row.porcentajeAdministracion ?? 6)),
  );
  if (pcts.size === 1) {
    return `${[...pcts][0]} sobre alquiler cobrado; si hubo mora en el mismo pago/período, la mora suma a la base del honorario`;
  }
  return propietarios
    .map((row) => `${propietarioRecordDisplayName(row)}: ${formatPorcentaje(row.porcentajeAdministracion ?? 6)}`)
    .join(" · ");
}
import {
  adjustmentIndexFromCatalogCode,
  contratoSupportsIndexAdjustment,
} from "@/lib/rental-adjustment";
import {
  contractPropertyLabel,
  inmuebleDisplayLabel,
  inmueblePropiedadNombre,
  inmuebleUbicacionCompleta,
} from "@/lib/inmuebles/display-label";
import { serviciosSummaryFromData } from "@/lib/mappers/servicios";

type BillingSnapshot = {
  diasAtraso: number;
  estadoCode: string;
  mesLabel: string;
  amount: string;
  filterStatus: RentalFilterStatus;
};

function mapEstado(
  estadoCode: string,
  diasAtraso: number,
  ajustePendiente: boolean,
  cobrarPendiente: boolean,
): { status: RentalRow["status"]; filterStatus: RentalFilterStatus } {
  if (ajustePendiente) {
    return { status: { label: "Ajuste pendiente", variant: "warning" }, filterStatus: "ajuste_pendiente" };
  }
  if (estadoCode === "late" || diasAtraso > 0) {
    return { status: { label: "En mora", variant: "danger" }, filterStatus: "en_mora" };
  }
  if (cobrarPendiente) {
    return { status: { label: "A cobrar", variant: "warning" }, filterStatus: "al_dia" };
  }
  if (estadoCode === "partial") {
    return { status: { label: "Parcial", variant: "warning" }, filterStatus: "prox_mora" };
  }
  return { status: { label: "Al día", variant: "success" }, filterStatus: "al_dia" };
}

function latestCuota(cuotas: CuotaDetail[]): CuotaDetail | null {
  if (!cuotas.length) return null;
  return [...cuotas].sort((a, b) => {
    if (a.anioPeriodo !== b.anioPeriodo) return b.anioPeriodo - a.anioPeriodo;
    return b.mesPeriodo - a.mesPeriodo;
  })[0] ?? null;
}

function serviciosFromContrato(
  servicios: ServicioContratoRecord[],
  periodos: PeriodoServicioRecord[],
): RentalRow["servicios"] {
  return serviciosSummaryFromData(servicios, periodos);
}

export type DashboardContractMeta = {
  fechaVencimiento?: string;
  ultimoAjusteEn?: string | null;
};

export function buildDashboardContractMeta(resumen: DashboardResumen): Map<number, DashboardContractMeta> {
  const map = new Map<number, DashboardContractMeta>();

  for (const item of resumen.cobrarEsteMes) {
    map.set(item.contratoId, {
      ...map.get(item.contratoId),
      fechaVencimiento: item.fechaVencimiento,
    });
  }
  for (const item of resumen.enMora) {
    map.set(item.contratoId, {
      ...map.get(item.contratoId),
      fechaVencimiento: item.fechaVencimiento,
    });
  }
  for (const item of resumen.ajustePendiente) {
    map.set(item.contratoId, {
      ...map.get(item.contratoId),
      ultimoAjusteEn: item.ultimoAjusteEn,
    });
  }

  return map;
}

function monthLabelFromIsoDate(isoDate: string | undefined): string {
  if (!isoDate) return "—";
  const [year, month] = isoDate.split("-");
  const anio = Number(year);
  const mes = Number(month);
  if (!Number.isFinite(anio) || !Number.isFinite(mes)) return "—";
  return formatMonthYear(anio, mes);
}

function mapServiciosResumen(resumen: ServiciosTableSummary): RentalRow["servicios"] {
  return {
    summary: resumen.summary,
    detail: resumen.detail,
    status: resumen.status,
  };
}

function mapOperativaToRentalFields(
  contrato: ContratoListItem,
  operativa: ContratoOperativa,
): Pick<
  RentalRow,
  | "month"
  | "daysOverdue"
  | "status"
  | "filterStatus"
  | "needsAdjustment"
  | "needsCollection"
  | "ultimoAjusteEn"
> {
  const daysUntilContractEnd = daysUntilDate(contrato.fechaFin);
  const needsRenewal = daysUntilContractEnd <= 30;
  const ajustePendiente = operativa.ajustePendiente && !needsRenewal;
  const needsCollection = operativa.aCobrarEsteMes;
  const diasAtraso = operativa.diasAtraso;
  const estadoCode = diasAtraso > 0 ? "late" : "pending";
  const { status, filterStatus } = mapEstado(estadoCode, diasAtraso, ajustePendiente, needsCollection);

  return {
    month: monthLabelFromIsoDate(operativa.fechaVencimientoCuota ?? undefined),
    daysOverdue: diasAtraso,
    status,
    filterStatus,
    needsAdjustment: ajustePendiente,
    needsCollection,
    ultimoAjusteEn: operativa.ultimoAjusteEn,
  };
}

export function mapContratoTableItemToRentalRow(
  contrato: ContratoTableItem,
  billing?: ReturnType<typeof buildBillingIndex>,
  dashboardMeta?: Map<number, DashboardContractMeta>,
): RentalRow {
  if (contrato.operativa) {
    const daysUntilContractEnd = daysUntilDate(contrato.fechaFin);
    const needsRenewal = daysUntilContractEnd <= 30;
    const currency = (contrato.codigoMoneda === "USD" ? "USD" : "ARS") as "ARS" | "USD";
    const operativaFields = mapOperativaToRentalFields(contrato, contrato.operativa);

    return {
      id: String(contrato.id),
      contractProperty: contractPropertyLabel(contrato.inmuebleCode, contrato.inmuebleTitle),
      tenant: contrato.inquilinoNombre,
      amount: formatMoney(contrato.montoAlquiler, contrato.codigoMoneda),
      currency,
      contractStart: formatDateDisplay(contrato.fechaInicio),
      contractEnd: formatDateDisplay(contrato.fechaFin),
      daysUntilContractEnd,
      canAdjust: contratoSupportsIndexAdjustment(contrato),
      needsRenewal,
      servicios: mapServiciosResumen(contrato.serviciosResumen),
      ...operativaFields,
    };
  }

  const row = mapContratoListItemToRentalRow(contrato, billing!, dashboardMeta!);
  return { ...row, servicios: mapServiciosResumen(contrato.serviciosResumen) };
}

export function mapContratoListItemToRentalRow(
  contrato: ContratoListItem,
  billing: ReturnType<typeof buildBillingIndex>,
  dashboardMeta: Map<number, DashboardContractMeta>,
  servicios: ServicioContratoRecord[] = [],
  periodos: PeriodoServicioRecord[] = [],
): RentalRow {
  const mora = billing.moraByContrato.get(contrato.id);
  const cobrar = billing.cobrarByContrato.get(contrato.id);
  const ajusteItem = billing.ajusteByContrato.get(contrato.id);
  const meta = dashboardMeta.get(contrato.id);
  const daysUntilContractEnd = daysUntilDate(contrato.fechaFin);
  const needsRenewal = daysUntilContractEnd <= 30;
  const ajustePendiente = Boolean(ajusteItem) && !needsRenewal;
  const needsCollection = Boolean(cobrar) && !mora;

  const diasAtraso = mora?.diasAtraso ?? 0;
  const estadoCode = mora ? "late" : "pending";
  const { status, filterStatus } = mapEstado(estadoCode, diasAtraso, ajustePendiente, needsCollection);

  const currency = (contrato.codigoMoneda === "USD" ? "USD" : "ARS") as "ARS" | "USD";

  return {
    id: String(contrato.id),
    contractProperty: contractPropertyLabel(contrato.inmuebleCode, contrato.inmuebleTitle),
    tenant: contrato.inquilinoNombre,
    month: monthLabelFromIsoDate(meta?.fechaVencimiento),
    amount: formatMoney(contrato.montoAlquiler, contrato.codigoMoneda),
    currency,
    daysOverdue: diasAtraso,
    status,
    filterStatus,
    contractStart: formatDateDisplay(contrato.fechaInicio),
    contractEnd: formatDateDisplay(contrato.fechaFin),
    daysUntilContractEnd,
    canAdjust: contratoSupportsIndexAdjustment(contrato),
    needsAdjustment: ajustePendiente,
    needsRenewal,
    needsCollection,
    ultimoAjusteEn: ajusteItem?.ultimoAjusteEn ?? meta?.ultimoAjusteEn ?? null,
    servicios: serviciosFromContrato(servicios, periodos),
  };
}

export function buildBillingIndex(resumen: DashboardResumen) {
  const ajusteByContrato = new Map(
    resumen.ajustePendiente.map((item) => [item.contratoId, item]),
  );

  const moraByContrato = new Map<number, { diasAtraso: number; saldoTotal: string; codigoMoneda: string }>();
  for (const item of resumen.enMora) {
    if (ajusteByContrato.has(item.contratoId)) continue;
    moraByContrato.set(item.contratoId, {
      diasAtraso: item.diasAtraso,
      saldoTotal: item.saldoTotal,
      codigoMoneda: item.codigoMoneda,
    });
  }
  const cobrarByContrato = new Map<number, { saldoTotal: string; codigoMoneda: string }>();
  for (const item of resumen.cobrarEsteMes) {
    cobrarByContrato.set(item.contratoId, {
      saldoTotal: item.saldoTotal,
      codigoMoneda: item.codigoMoneda,
    });
  }

  return { moraByContrato, ajusteByContrato, cobrarByContrato };
}

export function mapContratoToRentalRow(
  contrato: ContratoRecord,
  cuotas: CuotaDetail[],
  servicios: ServicioContratoRecord[],
  periodos: PeriodoServicioRecord[],
  inquilinoNombre: string,
  inmuebleTitle: string,
  billing: ReturnType<typeof buildBillingIndex>,
  inmuebleCode?: string | null,
): RentalRow {
  const cuota = latestCuota(cuotas);
  const mora = billing.moraByContrato.get(contrato.id);
  const cobrar = billing.cobrarByContrato.get(contrato.id);
  const ajusteItem = billing.ajusteByContrato.get(contrato.id);
  const daysUntilContractEnd = daysUntilDate(contrato.fechaFin);
  const needsRenewal = daysUntilContractEnd <= 30;
  const ajustePendiente = Boolean(ajusteItem) && !needsRenewal;
  const needsCollection = Boolean(cobrar) && !mora;

  const diasAtraso = ajustePendiente ? 0 : (mora?.diasAtraso ?? cuota?.mora?.diasAtraso ?? 0);
  const estadoCode = ajustePendiente ? "pending" : mora ? "late" : (cuota?.estadoCode ?? "pending");
  const { status, filterStatus } = mapEstado(estadoCode, diasAtraso, ajustePendiente, needsCollection);

  const currency = (contrato.codigoMoneda === "USD" ? "USD" : "ARS") as "ARS" | "USD";

  const code = inmuebleCode ?? `REF-${contrato.id}`;

  return {
    id: String(contrato.id),
    contractProperty: contractPropertyLabel(code, inmuebleTitle),
    tenant: inquilinoNombre,
    month: cuota ? formatMonthYear(cuota.anioPeriodo, cuota.mesPeriodo) : "—",
    amount: formatMoney(contrato.montoAlquiler, contrato.codigoMoneda),
    currency,
    daysOverdue: diasAtraso,
    status,
    filterStatus,
    contractStart: formatDateDisplay(contrato.fechaInicio),
    contractEnd: formatDateDisplay(contrato.fechaFin),
    daysUntilContractEnd,
    canAdjust: contratoSupportsIndexAdjustment(contrato),
    needsAdjustment: ajustePendiente,
    needsRenewal,
    needsCollection,
    ultimoAjusteEn: ajusteItem?.ultimoAjusteEn ?? null,
    servicios: serviciosFromContrato(servicios, periodos),
  };
}

export function mapContratoDetailToFicha(
  detail: ContratoDetail,
  propietarios: InmuebleFichaPropietario[],
  inmuebleContext?: {
    localidad?: { name: string; province?: string | null } | null;
    tipoName?: string | null;
  } | null,
): ContractDetail {
  const code = detail.inmueble?.code ?? `REF-${detail.id}`;
  const propertyName = detail.inmueble
    ? inmueblePropiedadNombre(detail.inmueble, inmuebleContext?.tipoName)
    : "Inmueble";
  const propertyLocation = detail.inmueble
    ? inmuebleUbicacionCompleta(detail.inmueble, inmuebleContext?.localidad)
    : "—";
  const drawerRef = detail.inmueble ? inmuebleDisplayLabel(detail.inmueble) : "Inmueble";
  const tenant = detail.inquilino ? personaDisplayName(detail.inquilino) : "—";
  const owner =
    propietarios
      .map((p) => propietarioRecordDisplayName(p))
      .filter((name) => name !== "—")
      .join(" · ") || "—";
  const indexCode =
    adjustmentIndexFromCatalogCode(detail.tipoIndice?.code) ??
    (detail.tipoIndice?.code?.toUpperCase() as AdjustmentIndex | undefined) ??
    "ICL";
  const moraResumen = moraResumenFromContrato(detail);
  const depositMonto = detail.deposito?.monto ?? detail.montoDeposito;
  const depositMoneda = detail.deposito?.codigoMoneda ?? detail.codigoMonedaDeposito;
  const depositAmount =
    depositMonto && depositMoneda ? formatMoney(depositMonto, depositMoneda) : "—";

  const estadoLabel =
    detail.estado === "active"
      ? "Activo"
      : detail.estado === "finished"
        ? "Finalizado"
        : detail.estado === "terminated"
          ? "Rescindido"
          : detail.estado;

  const ajusteMeses = detail.frecuenciaAjusteMeses
    ? formatFrecuenciaAjusteLabel(detail.frecuenciaAjusteMeses)
    : "Sin ajuste programado";

  return {
    id: String(detail.id),
    drawerRef,
    propertyCode: code,
    estado: estadoLabel,
    contractStart: formatDateDisplay(detail.fechaInicio),
    contractEnd: formatDateDisplay(detail.fechaFin),
    billingFrom: cobranzaDesdeDiffersFromInicio(detail.fechaInicio, detail.cobranzaDesde)
      ? formatDateDisplay(detail.cobranzaDesde!)
      : null,
    property: propertyName,
    propertyLocation,
    tenant,
    owner,
    guarantors: detail.garantes.length ? formatGuarantorCount(detail.garantes.length) : "—",
    adjustmentIndex: indexCode,
    adjustmentFrequency: ajusteMeses,
    paymentDueDay: `Día ${detail.diaVencimientoPago} de cada mes`,
    previousAmount: formatMoney(detail.montoAlquiler, detail.codigoMoneda),
    depositAmount,
    calculatedNewAmount: formatMoney(detail.montoAlquiler, detail.codigoMoneda),
    daysSince10: "—",
    moraTipo: moraResumen.tipoLabel,
    moraRecargoLabel: moraResumen.recargoFieldLabel,
    moraRecargoValue: moraResumen.recargoValue,
    adjustmentNotes: detail.notasIndice?.trim() || null,
    contractNotes: detail.notas?.trim() || null,
    honorariosAdministracion: honorariosAdministracionResumen(propietarios),
  };
}
