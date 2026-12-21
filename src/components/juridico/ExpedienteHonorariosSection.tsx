"use client";

import { FileDown, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { editSurfaceClass } from "@/components/juridico/juridico-ui";
import { ButtonDanger, ButtonOutline, ButtonPrimary } from "@/components/ui/Button";
import { EnumSelect } from "@/components/ui/EnumSelect";
import { Modal } from "@/components/ui/Modal";
import { MoneyAmountField } from "@/components/ui/MoneyAmountField";
import { RocchiaDateField } from "@/components/ui/RocchiaDateField";
import {
  ApiError,
  anularExpedienteRecibo,
  createExpedienteRecibo,
  downloadExpedienteReciboPdf,
  fetchMediosPago,
  updateExpediente,
} from "@/lib/api";
import type { CatalogoItem } from "@/lib/api/types";
import { downloadBlob, formatMoney, parseAmountInput } from "@/lib/format";
import { defaultMedioPagoParaCobro, mediosPagoParaCobro } from "@/lib/mappers/medios-pago";
import {
  CONCEPTO_RECIBO_LABEL,
  MODALIDAD_PAGO_LABEL,
  expedienteReciboListTitle,
  resolveExpedienteClientePrincipalNombre,
  type ExpedienteDetail,
  type ModalidadPagoExpediente,
  type ReciboExpediente,
} from "@/lib/juridico/model";
export function ExpedienteHonorariosSection({
  expediente,
  token,
  saving,
  onUpdated,
  onError,
  onAuthError,
}: {
  expediente: ExpedienteDetail;
  token: string;
  saving: boolean;
  onUpdated: (next: ExpedienteDetail) => void;
  onError: (message: string) => void;
  onAuthError: () => void;
}) {
  const [mediosPago, setMediosPago] = useState<CatalogoItem[]>([]);
  const [editPrecio, setEditPrecio] = useState(false);
  const [montoPrecio, setMontoPrecio] = useState("");
  const [codigoMoneda, setCodigoMoneda] = useState<"ARS" | "USD">("ARS");
  const [modalidadPago, setModalidadPago] = useState<ModalidadPagoExpediente>("contado");
  const [modalCobro, setModalCobro] = useState(false);
  const [fechaPago, setFechaPago] = useState("");
  const [medioPagoId, setMedioPagoId] = useState<number | "">("");
  const [montoCobro, setMontoCobro] = useState("");
  const [localSaving, setLocalSaving] = useState(false);
  const [anularId, setAnularId] = useState<number | null>(null);

  const monedaExpediente = expediente.codigoMoneda ?? "ARS";
  const saldoSugerido = expediente.cobros.saldoPendiente;
  const clientePrincipalNombre = useMemo(
    () => resolveExpedienteClientePrincipalNombre(expediente),
    [expediente],
  );
  const mediosPagoCobro = useMemo(() => mediosPagoParaCobro(mediosPago), [mediosPago]);

  useEffect(() => {
    void fetchMediosPago(token)
      .then((res) => setMediosPago(res.items))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) onAuthError();
      });
  }, [token, onAuthError]);

  const resetPrecioDraft = useCallback(() => {
    setMontoPrecio(expediente.montoPrecio != null ? String(expediente.montoPrecio) : "");
    setCodigoMoneda(expediente.codigoMoneda ?? "ARS");
    setModalidadPago(expediente.modalidadPago ?? "contado");
  }, [expediente]);

  const tarjetas = useMemo(
    () => [
      {
        titulo: "Precio acordado",
        valor:
          expediente.montoPrecio != null && expediente.codigoMoneda
            ? formatMoney(String(expediente.montoPrecio), expediente.codigoMoneda)
            : "Sin definir",
        detalle: expediente.modalidadPago ? MODALIDAD_PAGO_LABEL[expediente.modalidadPago] : null,
      },
      {
        titulo: "Cobrado (honorarios)",
        valor: formatMoney(String(expediente.cobros.totalCobradoHonorarios), monedaExpediente),
        detalle: null,
      },
      {
        titulo: "Saldo pendiente",
        valor:
          expediente.cobros.saldoPendiente != null
            ? formatMoney(String(expediente.cobros.saldoPendiente), monedaExpediente)
            : "—",
        detalle: null,
      },
    ],
    [expediente, monedaExpediente],
  );

  async function guardarPrecio() {
    const monto = montoPrecio.trim() ? parseAmountInput(montoPrecio) : null;
    if (montoPrecio.trim() && (monto == null || monto <= 0)) {
      onError("Indicá un monto válido o dejá el campo vacío");
      return;
    }
    setLocalSaving(true);
    onError("");
    try {
      const next = await updateExpediente(token, expediente.id, {
        montoPrecio: monto,
        codigoMoneda: monto != null ? codigoMoneda : null,
        modalidadPago: monto != null ? modalidadPago : null,
      });
      onUpdated(next);
      setEditPrecio(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthError();
        return;
      }
      onError(err instanceof ApiError ? err.message : "No se pudo guardar el precio");
    } finally {
      setLocalSaving(false);
    }
  }

  function abrirCobro() {
    setFechaPago(new Date().toISOString().slice(0, 10));
    setMedioPagoId(defaultMedioPagoParaCobro(mediosPago)?.id ?? "");
    const montoInicial =
      saldoSugerido != null && saldoSugerido > 0 ? String(saldoSugerido) : "";
    setMontoCobro(montoInicial);
    setModalCobro(true);
  }

  async function emitirCobro() {
    if (!fechaPago || !medioPagoId) {
      onError("Completá la fecha y la forma de pago");
      return;
    }
    const monto = parseAmountInput(montoCobro);
    if (monto == null || monto <= 0) {
      onError("Indicá un monto de honorarios mayor a cero");
      return;
    }
    setLocalSaving(true);
    onError("");
    try {
      const next = await createExpedienteRecibo(token, expediente.id, {
        fechaPago,
        codigoMoneda: expediente.codigoMoneda ?? codigoMoneda,
        medioPagoId: Number(medioPagoId),
        items: [{ concepto: "honorario", monto }],
      });
      onUpdated(next);
      setModalCobro(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthError();
        return;
      }
      onError(err instanceof ApiError ? err.message : "No se pudo registrar el cobro");
    } finally {
      setLocalSaving(false);
    }
  }

  async function verPdf(recibo: ReciboExpediente) {
    onError("");
    try {
      const { blob, filename } = await downloadExpedienteReciboPdf(token, recibo.id);
      const downloadName = filename ?? `pago-expediente-${recibo.id}.pdf`;
      const file = new File([blob], downloadName, { type: "application/pdf" });
      const url = URL.createObjectURL(file);
      const opened = window.open(url, "_blank", "noopener,noreferrer");
      if (!opened) downloadBlob(file, downloadName);
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthError();
        return;
      }
      onError(err instanceof ApiError ? err.message : "No se pudo abrir el recibo");
    }
  }

  async function confirmarAnular(reciboId: number) {
    setLocalSaving(true);
    onError("");
    try {
      const next = await anularExpedienteRecibo(token, reciboId);
      onUpdated(next);
      setAnularId(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthError();
        return;
      }
      onError(err instanceof ApiError ? err.message : "No se pudo anular el recibo");
    } finally {
      setLocalSaving(false);
    }
  }

  const busy = saving || localSaving;

  return (
    <div className="flex flex-col gap-6">
      <ResumenTarjetas tarjetas={tarjetas} />

      <section className={`flex flex-col gap-4 ${editSurfaceClass}`}>
        <SectionHeader
          title="Precio y modalidad"
          action={
            editPrecio ? null : (
              <ButtonOutline
                type="button"
                onClick={() => {
                  resetPrecioDraft();
                  setEditPrecio(true);
                }}
                disabled={busy}
              >
                Configurar
              </ButtonOutline>
            )
          }
        />
        {editPrecio ? (
          <div className="grid gap-4 md:grid-cols-3">
            <MoneyAmountField label="Precio / honorarios" value={montoPrecio} onChange={setMontoPrecio} />
            <EnumSelect
              label="Moneda"
              value={codigoMoneda}
              onChange={(value) => value && setCodigoMoneda(value as "ARS" | "USD")}
              options={[
                { value: "ARS", label: "ARS" },
                { value: "USD", label: "USD" },
              ]}
            />
            <EnumSelect
              label="Modalidad"
              value={modalidadPago}
              onChange={(value) => value && setModalidadPago(value as ModalidadPagoExpediente)}
              options={[
                { value: "contado", label: MODALIDAD_PAGO_LABEL.contado },
                { value: "financiado", label: MODALIDAD_PAGO_LABEL.financiado },
              ]}
            />
          </div>
        ) : (
          <p className="text-sm text-text-secondary">
            {expediente.montoPrecio != null && expediente.codigoMoneda
              ? `${formatMoney(String(expediente.montoPrecio), expediente.codigoMoneda)} · ${
                  expediente.modalidadPago ? MODALIDAD_PAGO_LABEL[expediente.modalidadPago] : ""
                }`
              : "Todavía no hay un precio acordado para este expediente."}
          </p>
        )}
        {editPrecio ? (
          <div className="flex flex-wrap gap-2">
            <ButtonPrimary type="button" disabled={busy} onClick={() => void guardarPrecio()}>
              Guardar precio
            </ButtonPrimary>
            <ButtonOutline
              type="button"
              disabled={busy}
              onClick={() => {
                resetPrecioDraft();
                setEditPrecio(false);
              }}
            >
              Cancelar
            </ButtonOutline>
            <ButtonOutline
              type="button"
              disabled={busy}
              onClick={() =>
                void updateExpediente(token, expediente.id, {
                  montoPrecio: null,
                  codigoMoneda: null,
                  modalidadPago: null,
                }).then(onUpdated)
              }
            >
              Quitar precio
            </ButtonOutline>
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-text-primary">Recibos emitidos</h3>
        <ButtonPrimary type="button" className="gap-2" onClick={abrirCobro} disabled={busy}>
          <Plus className="h-4 w-4" aria-hidden />
          Registrar cobro
        </ButtonPrimary>
      </div>

      {expediente.recibos.length === 0 ? (
        <p className="text-sm text-text-secondary">Todavía no hay recibos para este expediente.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {expediente.recibos.map((recibo) => (
            <ReciboRow
              key={recibo.id}
              recibo={recibo}
              listTitle={expedienteReciboListTitle(clientePrincipalNombre, recibo.fechaPago)}
              busy={busy}
              onPdf={() => void verPdf(recibo)}
              onAnular={() => setAnularId(recibo.id)}
            />
          ))}
        </ul>
      )}

      <Modal
        open={modalCobro}
        onClose={() => !busy && setModalCobro(false)}
        title="Registrar cobro"
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <ButtonOutline type="button" disabled={busy} onClick={() => setModalCobro(false)}>
              Cancelar
            </ButtonOutline>
            <ButtonPrimary type="button" disabled={busy} onClick={() => void emitirCobro()}>
              Emitir recibo
            </ButtonPrimary>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {saldoSugerido != null && saldoSugerido > 0 ? (
            <p className="rounded-md border border-border bg-bg-page/50 px-3 py-2 text-sm text-text-secondary">
              Saldo pendiente de honorarios: {formatMoney(String(saldoSugerido), monedaExpediente)}
            </p>
          ) : null}
          <div className="grid gap-4 md:grid-cols-2">
            <RocchiaDateField label="Fecha de pago" value={fechaPago} onChange={setFechaPago} />
            <EnumSelect
              label="Moneda"
              value={expediente.codigoMoneda ?? codigoMoneda}
              onChange={() => undefined}
              options={[{ value: expediente.codigoMoneda ?? codigoMoneda, label: expediente.codigoMoneda ?? codigoMoneda }]}
              disabled
            />
            <EnumSelect
              label="Forma de pago"
              value={medioPagoId === "" ? "" : String(medioPagoId)}
              onChange={(value) => setMedioPagoId(value ? Number(value) : "")}
              options={mediosPagoCobro.map((item) => ({ value: String(item.id), label: item.name }))}
            />
          </div>
          <MoneyAmountField
            label="Honorarios"
            value={montoCobro}
            onChange={setMontoCobro}
          />
        </div>
      </Modal>

      <Modal
        open={anularId != null}
        onClose={() => !busy && setAnularId(null)}
        title="¿Anular este recibo?"
        maxWidthClass="max-w-md"
        footer={
          <>
            <ButtonOutline type="button" disabled={busy} onClick={() => setAnularId(null)}>
              Cancelar
            </ButtonOutline>
            <ButtonDanger type="button" disabled={busy} onClick={() => anularId != null && void confirmarAnular(anularId)}>
              Anular recibo
            </ButtonDanger>
          </>
        }
      >
        <p className="text-sm text-text-secondary">El recibo quedará anulado y dejará de impactar en los totales del balance.</p>
      </Modal>
    </div>
  );
}

function ResumenTarjetas({
  tarjetas,
}: {
  tarjetas: Array<{ titulo: string; valor: string; detalle: string | null }>;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {tarjetas.map((tarjeta) => (
        <div key={tarjeta.titulo} className="rounded-md border border-border bg-bg-page px-4 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">{tarjeta.titulo}</p>
          <p className="mt-1 text-lg font-semibold text-text-primary">{tarjeta.valor}</p>
          {tarjeta.detalle ? <p className="text-xs text-text-secondary">{tarjeta.detalle}</p> : null}
        </div>
      ))}
    </div>
  );
}

function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      {action}
    </div>
  );
}

function ReciboRow({
  recibo,
  listTitle,
  busy,
  onPdf,
  onAnular,
}: {
  recibo: ReciboExpediente;
  listTitle: string;
  busy: boolean;
  onPdf: () => void;
  onAnular: () => void;
}) {
  const anulado = recibo.estado === "cancelled";
  const textoReciboClass = anulado
    ? "text-text-secondary line-through decoration-text-secondary/80"
    : "text-text-primary";
  const detalle = recibo.items
    .map((item) => `${CONCEPTO_RECIBO_LABEL[item.concepto]} ${formatMoney(String(item.monto), recibo.codigoMoneda)}`)
    .join(" · ");
  return (
    <li
      className={`rounded-md border border-border bg-bg-page px-4 py-3${anulado ? " opacity-80" : ""}`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className={`flex flex-wrap items-center gap-2${anulado ? " line-through decoration-text-secondary/80" : ""}`}>
            <p className={`text-sm font-semibold ${textoReciboClass}`}>{listTitle}</p>
            <span className="rounded border border-border bg-bg-page px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-text-secondary">
              {recibo.reciboNumber}
            </span>
          </div>
          <p className={`text-xs ${anulado ? "text-text-secondary line-through decoration-text-secondary/80" : "text-text-secondary"}`}>
            {detalle} · {recibo.medioPagoName} · {formatMoney(String(recibo.montoTotal), recibo.codigoMoneda)}
          </p>
          <p className={`text-xs font-medium ${anulado ? "text-danger" : "text-text-secondary"}`}>
            {anulado ? "Anulado" : "Emitido"}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <ButtonOutline type="button" className="gap-2" disabled={busy} onClick={onPdf}>
            <FileDown className="h-4 w-4" />
            PDF
          </ButtonOutline>
          {recibo.estado === "issued" ? (
            <ButtonDanger type="button" disabled={busy} onClick={onAnular}>
              Anular
            </ButtonDanger>
          ) : null}
        </div>
      </div>
    </li>
  );
}
