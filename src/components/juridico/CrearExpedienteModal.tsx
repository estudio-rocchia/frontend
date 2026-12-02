"use client";

import { ExpedienteClientesEditor } from "@/components/juridico/ExpedienteClientesEditor";
import { Notice } from "@/components/juridico/juridico-ui";
import { ButtonOutline, ButtonPrimary } from "@/components/ui/Button";
import { EnumSelect } from "@/components/ui/EnumSelect";
import { FormField, FormSection } from "@/components/ui/FormLayout";
import { Modal } from "@/components/ui/Modal";
import type { PersonaRecord } from "@/lib/api/types";
import { personaDisplayName } from "@/lib/format";
import type { RamaExpediente } from "@/lib/juridico/model";

type RamaOption = { value: string; label: string };

type CrearExpedienteModalProps = {
  open: boolean;
  saving: boolean;
  formError: string | null;
  token: string;
  clientes: PersonaRecord[];
  principalId: number | null;
  valorRama: string;
  ramaFormOptions: RamaOption[];
  rama: RamaExpediente;
  ramaLibre: boolean;
  ramaDetalle: string;
  caratula: string;
  onClose: () => void;
  onCreate: () => void;
  onClientesChange: (clientes: PersonaRecord[], principalId: number) => void;
  onElegirRama: (value: string) => void;
  onRamaDetalleChange: (value: string) => void;
  onCaratulaChange: (value: string) => void;
  onAuthError: () => void;
};

export function CrearExpedienteModal({
  open,
  saving,
  formError,
  token,
  clientes,
  principalId,
  valorRama,
  ramaFormOptions,
  rama,
  ramaLibre,
  ramaDetalle,
  caratula,
  onClose,
  onCreate,
  onClientesChange,
  onElegirRama,
  onRamaDetalleChange,
  onCaratulaChange,
  onAuthError,
}: CrearExpedienteModalProps) {
  const principal = clientes.find((item) => item.id === principalId);
  const puedeAbrir = clientes.length > 0 && principalId !== null && (rama !== "otra" || ramaDetalle.trim().length > 0);

  const pieEstado =
    clientes.length === 0
      ? "Agregá al menos un cliente para continuar."
      : `Principal: ${principal ? personaDisplayName(principal) : "—"}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nuevo expediente"
      subtitle="Definí quiénes participan y la rama. La carátula es opcional hasta que judicialicen."
      maxWidthClass="max-w-2xl"
      footer={
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-text-secondary">{pieEstado}</p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <ButtonOutline type="button" className="w-full sm:w-auto" onClick={onClose} disabled={saving}>
              Cancelar
            </ButtonOutline>
            <ButtonPrimary
              type="button"
              className="w-full sm:w-auto"
              onClick={onCreate}
              disabled={saving || !puedeAbrir}
            >
              {saving ? "Abriendo…" : "Abrir expediente"}
            </ButtonPrimary>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {formError ? <Notice tone="danger">{formError}</Notice> : null}

        <section className="overflow-hidden rounded-md border border-border bg-bg-card shadow-[var(--shadow-card)]">
          <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border bg-bg-page/50 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Clientes</h3>
              <p className="mt-0.5 text-xs text-text-secondary">
                Obligatorio. Marcá el principal con la estrella.
              </p>
            </div>
            <span className="rounded-full bg-bg-page px-2.5 py-0.5 text-xs font-medium tabular-nums text-text-secondary">
              {clientes.length} vinculado{clientes.length === 1 ? "" : "s"}
            </span>
          </header>
          <div className="flex flex-col gap-4 p-4">
            <ExpedienteClientesEditor
              token={token}
              clientes={clientes}
              principalId={principalId}
              variant="embedded"
              onChange={onClientesChange}
              onAuthError={onAuthError}
              emptyHint="Todavía no hay clientes. Buscá o creá uno abajo."
            />
          </div>
        </section>

        <FormSection title="Datos del expediente" variant="prominent">
          <div className="flex flex-col gap-4 rounded-md border border-border bg-bg-page/30 p-4">
            <EnumSelect
              label="Rama"
              value={valorRama}
              onChange={(value) => value && onElegirRama(value)}
              options={ramaFormOptions}
            />
            {rama === "otra" && ramaLibre ? (
              <FormField
                label="¿De qué rama se trata?"
                value={ramaDetalle}
                onChange={onRamaDetalleChange}
                placeholder="Ej. Daños y perjuicios"
              />
            ) : null}
            <FormField
              label="Carátula"
              value={caratula}
              onChange={onCaratulaChange}
              placeholder="Solo si ya está judicializado"
            />
          </div>
        </FormSection>
      </div>
    </Modal>
  );
}
