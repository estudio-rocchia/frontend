"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { ButtonOutline, ButtonPrimary } from "@/components/ui/Button";
import { ContractAdjustmentFields } from "@/components/alquileres/ContractAdjustmentFields";
import { ChipToggle, FieldBlock, FormField, FormSection } from "@/components/ui/FormLayout";
import type { AdjustmentIndex } from "@/data/alquileres-contract-details";
import type { ContratoDetail } from "@/lib/api/types";
import { previewActualizacionDeposito } from "@/lib/api";
import { formatMoney, moneyClassName, personaDisplayName } from "@/lib/format";
import { MoraPunitoriaFields } from "@/components/alquileres/MoraPunitoriaFields";
import {
  DEFAULT_MORA_PUNITORIA,
  type MoraPunitoriaForm,
  isMoraPunitoriaValid,
  moraPunitoriaFromContrato,
} from "@/lib/mora-punitoria";
import {
  adjustmentIndexLabel,
  defaultFrecuenciaAjuste,
  formatFrecuenciaAjusteLabel,
  indiceCodeFromContrato,
  montoFromApi,
} from "@/lib/rental-adjustment";
import { validateCobranzaDesdeForm } from "@/lib/alquileres/contract-dates";
import { formInputClass } from "@/lib/ui/interactive-focus";

export type EditContractForm = {
  fechaInicio: string;
  fechaFin: string;
  cobranzaDesde: string;
  amount: string;
  depositAmount: string;
  depositCurrency: "ARS" | "USD";
  index: AdjustmentIndex;
  frecuenciaAjusteMeses: number;
  notasIndice: string;
  notas: string;
  mora: MoraPunitoriaForm;
};

function buildFormFromContrato(contrato: ContratoDetail): EditContractForm {
  const depositMonto = contrato.deposito?.monto ?? contrato.montoDeposito;
  const depositCurrency =
    (contrato.codigoMonedaDeposito ?? contrato.codigoMoneda).trim() === "USD" ? "USD" : "ARS";

  return {
    fechaInicio: contrato.fechaInicio,
    fechaFin: contrato.fechaFin,
    cobranzaDesde: contrato.cobranzaDesde ?? "",
    amount: montoFromApi(contrato.montoAlquiler),
    depositAmount: montoFromApi(depositMonto ?? ""),
    depositCurrency,
    index: indiceCodeFromContrato(contrato) ?? "ICL",
    frecuenciaAjusteMeses: defaultFrecuenciaAjuste(contrato),
    notasIndice: contrato.notasIndice ?? "",
    notas: contrato.notas ?? "",
    mora: moraPunitoriaFromContrato(contrato),
  };
}

const emptyForm: EditContractForm = {
  fechaInicio: "",
  fechaFin: "",
  cobranzaDesde: "",
  amount: "",
  depositAmount: "",
  depositCurrency: "ARS",
  index: "ICL",
  frecuenciaAjusteMeses: 12,
  notasIndice: "",
  notas: "",
  mora: DEFAULT_MORA_PUNITORIA,
};

export function EditContractModal({
  open,
  contrato,
  token,
  lockRentTerms = false,
  onGoToAdjust,
  onClose,
  onSubmit,
  submitting = false,
}: {
  open: boolean;
  contrato: ContratoDetail | null;
  token?: string | null;
  lockRentTerms?: boolean;
  onGoToAdjust?: () => void;
  onClose: () => void;
  onSubmit: (form: EditContractForm) => void;
  submitting?: boolean;
}) {
  const [form, setForm] = useState<EditContractForm>(emptyForm);
  const [fieldError, setFieldError] = useState<{ id: string; message: string } | null>(null);
  const [depositPreview, setDepositPreview] = useState<{
    montoAnterior: string;
    montoNuevo: string;
    diferencia: string;
    codigoMoneda: string;
    requiereCobro: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open || !contrato) return;
    setForm(buildFormFromContrato(contrato));
    setDepositPreview(null);
  }, [open, contrato?.id]);

  const depositTarget = useMemo(() => {
    const parsed = Number(form.depositAmount.replace(/\D/g, ""));
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return String(parsed);
  }, [form.depositAmount]);

  useEffect(() => {
    if (lockRentTerms || !open || !contrato || !token || !depositTarget) {
      setDepositPreview(null);
      return;
    }

    const timer = window.setTimeout(() => {
      void previewActualizacionDeposito(token, contrato.id, depositTarget)
        .then(setDepositPreview)
        .catch(() => setDepositPreview(null));
    }, 300);

    return () => window.clearTimeout(timer);
  }, [open, contrato, token, depositTarget, lockRentTerms]);

  function handleClose() {
    setForm(emptyForm);
    setFieldError(null);
    onClose();
  }

  function validate(): { id: string; message: string } | null {
    if (!form.fechaInicio) return { id: "edit-fecha-inicio", message: "Ingresá la fecha de inicio." };
    if (!form.fechaFin) return { id: "edit-fecha-fin", message: "Ingresá la fecha de fin." };
    if (form.fechaFin <= form.fechaInicio) {
      return { id: "edit-fecha-fin", message: "La fecha de fin tiene que ser posterior al inicio." };
    }
    const cobranzaFailure = validateCobranzaDesdeForm(
      form.fechaInicio,
      form.fechaFin,
      form.cobranzaDesde,
    );
    if (cobranzaFailure) {
      return { id: "edit-cobranza-desde", message: cobranzaFailure };
    }
    if (!lockRentTerms) {
      const amount = Number.parseFloat(form.amount.replace(/\D/g, ""));
      if (!form.amount.trim() || !Number.isFinite(amount) || amount <= 0) {
        return { id: "edit-monto", message: "Ingresá un monto mensual mayor a cero." };
      }
      const deposit = Number.parseFloat(form.depositAmount.replace(/\D/g, ""));
      if (!form.depositAmount.trim() || !Number.isFinite(deposit) || deposit <= 0) {
        return { id: "edit-deposito", message: "Ingresá un depósito de garantía mayor a cero." };
      }
    }
    if (!isMoraPunitoriaValid(form.mora)) {
      const dia = Number.parseInt(form.mora.diaVencimientoPago, 10);
      if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
        return { id: "edit-mora-dia", message: "Ingresá un día de vencimiento entre 1 y 31." };
      }
      if (form.mora.moraTipo === "daily_percentage") {
        return { id: "edit-mora-tasa", message: "Ingresá un recargo diario mayor a 0 y menor a 100." };
      }
      return { id: "edit-mora-fijo", message: "Ingresá un monto fijo por día mayor a cero." };
    }
    return null;
  }

  function handleSave() {
    const failure = validate();
    setFieldError(failure);
    if (failure) {
      document.getElementById(failure.id)?.focus();
      return;
    }
    onSubmit(form);
  }

  function patch(partial: Partial<EditContractForm>) {
    setForm((prev) => ({ ...prev, ...partial }));
  }

  const inmuebleLabel = contrato?.inmueble
    ? `${contrato.inmueble.code} · ${contrato.inmueble.title}`
    : "Inmueble";
  const inquilinoLabel = contrato?.inquilino ? personaDisplayName(contrato.inquilino) : "—";
  const propertyAddress = contrato?.inmueble?.direccion ?? contrato?.inmueble?.title ?? "—";
  const rentCurrency = contrato?.codigoMoneda.trim() === "USD" ? "USD" : "ARS";
  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Editar contrato"
      subtitle={contrato ? `${inmuebleLabel} · ${inquilinoLabel}` : "Cargando…"}
      maxWidthClass="max-w-xl"
      footer={
        <>
          <ButtonOutline type="button" onClick={handleClose} disabled={submitting}>
            Cancelar
          </ButtonOutline>
          <ButtonPrimary
            type="button"
            className="gap-2"
            disabled={submitting}
            onClick={handleSave}
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> : null}
            {submitting ? "Guardando…" : "Guardar cambios"}
          </ButtonPrimary>
        </>
      }
    >
      {submitting ? (
        <div className="flex min-h-72 flex-col items-center justify-center gap-3" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
          <p className="text-sm font-medium text-text-primary">Guardando los datos del contrato</p>
        </div>
      ) : contrato ? (
        <div className="flex flex-col gap-8">
          <FormSection title="Propiedad" variant="prominent">
            <div className="flex flex-col gap-4">
              <FieldBlock label="Inmueble" value={inmuebleLabel} />
              <FieldBlock label="Dirección" value={propertyAddress} />
            </div>
          </FormSection>

          <FormSection title="Partes" variant="prominent">
            <FieldBlock label="Inquilino" value={inquilinoLabel} />
          </FormSection>

          <FormSection title="Condiciones económicas" variant="prominent">
            <div className="flex flex-col gap-4">
              {lockRentTerms ? (
                <div className="rounded-sm border border-primary/25 bg-primary-soft/40 px-4 py-3 text-[13px] text-text-primary">
                  <p>
                    Este contrato ya tiene cuotas generadas. Para cambiar el alquiler, el índice, la
                    frecuencia o el depósito usá{" "}
                    <strong className="font-semibold">Ajustar alquiler</strong>, no esta pantalla.
                  </p>
                  {onGoToAdjust ? (
                    <button
                      type="button"
                      className="mt-2 text-[13px] font-semibold text-primary hover:underline"
                      onClick={onGoToAdjust}
                    >
                      Ir a ajustar alquiler
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="edit-fecha-inicio"
                  label="Fecha de inicio del contrato"
                  type="date"
                  value={form.fechaInicio}
                  onChange={(v) => patch({ fechaInicio: v })}
                  invalid={fieldError?.id === "edit-fecha-inicio"}
                  error={fieldError?.id === "edit-fecha-inicio" ? fieldError.message : undefined}
                />
                <FormField
                  id="edit-fecha-fin"
                  label="Fecha de fin del contrato"
                  type="date"
                  value={form.fechaFin}
                  onChange={(v) => patch({ fechaFin: v })}
                  invalid={fieldError?.id === "edit-fecha-fin"}
                  error={fieldError?.id === "edit-fecha-fin" ? fieldError.message : undefined}
                />
                <div className="sm:col-span-2">
                  <FormField
                    id="edit-cobranza-desde"
                    label="Fecha operativa (inicio de cobro)"
                    type="date"
                    value={form.cobranzaDesde}
                    onChange={(v) => patch({ cobranzaDesde: v })}
                    invalid={fieldError?.id === "edit-cobranza-desde"}
                    error={
                      fieldError?.id === "edit-cobranza-desde" ? fieldError.message : undefined
                    }
                  />
                  <p className="mt-1 text-[11px] leading-snug text-text-secondary">
                    Opcional para contratos ya vigentes: el sistema generará cuotas a partir de esta fecha sin crear
                    meses anteriores.
                  </p>
                </div>
              </div>
              {lockRentTerms ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <FieldBlock
                    label={`Monto mensual (${rentCurrency})`}
                    value={formatMoney(form.amount.replace(/\D/g, "") || "0", rentCurrency)}
                  />
                  <FieldBlock
                    label="Depósito de garantía"
                    value={formatMoney(
                      form.depositAmount.replace(/\D/g, "") || "0",
                      form.depositCurrency,
                    )}
                  />
                  <FieldBlock label="Moneda del depósito" value={form.depositCurrency} />
                  <FieldBlock
                    label="Índice de ajuste"
                    value={adjustmentIndexLabel(form.index)}
                  />
                  <FieldBlock
                    label="Frecuencia de ajuste"
                    value={formatFrecuenciaAjusteLabel(form.frecuenciaAjusteMeses)}
                  />
                  {form.notasIndice.trim() ? (
                    <FieldBlock label="Notas del índice" value={form.notasIndice} />
                  ) : null}
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    id="edit-monto"
                    label={`Monto mensual (${rentCurrency})`}
                    value={form.amount}
                    onChange={(v) => patch({ amount: v })}
                    placeholder="485000 o 1200"
                    invalid={fieldError?.id === "edit-monto"}
                    error={fieldError?.id === "edit-monto" ? fieldError.message : undefined}
                  />
                  <FormField
                    id="edit-deposito"
                    label="Depósito de garantía"
                    value={form.depositAmount}
                    onChange={(v) => patch({ depositAmount: v })}
                    placeholder="Igual al alquiler mensual"
                    invalid={fieldError?.id === "edit-deposito"}
                    error={fieldError?.id === "edit-deposito" ? fieldError.message : undefined}
                  />
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-semibold text-text-secondary">
                      Moneda del depósito
                    </span>
                    <ChipToggle
                      options={["ARS", "USD"]}
                      value={form.depositCurrency}
                      onChange={(c) => patch({ depositCurrency: c as "ARS" | "USD" })}
                    />
                  </div>
                </div>
              )}
              {!lockRentTerms && depositPreview?.requiereCobro ? (
                <div className="rounded-sm border border-primary/20 bg-primary-soft/50 px-4 py-3 text-[13px] text-text-primary">
                  Depósito actual:{" "}
                  <span className={moneyClassName}>
                    {formatMoney(depositPreview.montoAnterior, depositPreview.codigoMoneda)}
                  </span>
                  . Diferencia a cobrar al inquilino:{" "}
                  <strong className={moneyClassName}>
                    {formatMoney(depositPreview.diferencia, depositPreview.codigoMoneda)}
                  </strong>
                  .
                </div>
              ) : null}
              {!lockRentTerms ? (
                <ContractAdjustmentFields
                  value={{
                    index: form.index,
                    frecuenciaAjusteMeses: form.frecuenciaAjusteMeses,
                    notasIndice: form.notasIndice,
                  }}
                  onChange={(partial) => patch(partial)}
                />
              ) : null}
            </div>
          </FormSection>

          <MoraPunitoriaFields
            value={form.mora}
            onChange={(mora) => patch({ mora })}
            sectionVariant="prominent"
            ids={{ dia: "edit-mora-dia", tasa: "edit-mora-tasa", fijo: "edit-mora-fijo" }}
            invalidId={fieldError?.id}
            error={fieldError?.message}
          />

          <FormSection title="Notas del contrato" variant="prominent">
            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-text-secondary">
                Observaciones internas (opcional)
              </span>
              <textarea
                id="edit-notas"
                value={form.notas}
                maxLength={500}
                onChange={(event) => patch({ notas: event.target.value })}
                placeholder="Cláusulas, acuerdos verbales, recordatorios…"
                className={`${formInputClass} min-h-24`}
              />
            </label>
          </FormSection>
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-text-secondary">Cargando contrato…</p>
      )}
    </Modal>
  );
}
