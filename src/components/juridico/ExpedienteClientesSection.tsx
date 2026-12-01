"use client";

import { ButtonOutline, ButtonPrimary } from "@/components/ui/Button";
import {
  ExpedienteClientesEditor,
  ExpedienteClientesList,
} from "@/components/juridico/ExpedienteClientesEditor";
import type { PersonaRecord } from "@/lib/api/types";
import { personaDisplayName } from "@/lib/format";
import type { ExpedienteCliente, ExpedienteDetail } from "@/lib/juridico/model";

type ExpedienteClientesSectionProps = {
  expediente: ExpedienteDetail;
  editClientes: boolean;
  token: string | null;
  saving: boolean;
  draftClientes: ExpedienteCliente[];
  draftPrincipalId: number | null;
  onToggleEdit: () => void;
  onDraftChange: (clientes: ExpedienteCliente[], principalId: number) => void;
  onSave: () => void;
  onAuthError: () => void;
};

function toPersonaRecords(clientes: ExpedienteCliente[]): PersonaRecord[] {
  return clientes.map((item) => ({
    id: item.persona.id,
    tipoPersona: "natural" as const,
    uuidPublico: String(item.persona.id),
    nombre: item.persona.nombre,
    apellido: item.persona.apellido,
    razonSocial: item.persona.razonSocial,
    numeroDocumento: item.persona.numeroDocumento,
    tipoDocumento: item.persona.numeroDocumento ? "DNI" : null,
    cuit: null,
    email: item.persona.email,
    phone: item.persona.phone,
    activo: true,
    creadoEn: "",
    actualizadoEn: "",
  }));
}

function fromPersonaRecords(personas: PersonaRecord[], principalId: number): ExpedienteCliente[] {
  return personas.map((persona) => ({
    personaId: persona.id,
    esPrincipal: persona.id === principalId,
    persona: {
      id: persona.id,
      nombre: persona.nombre,
      apellido: persona.apellido,
      razonSocial: persona.razonSocial,
      numeroDocumento: persona.numeroDocumento ?? null,
      email: persona.email,
      phone: persona.phone,
    },
  }));
}

function clientesVisibles(expediente: ExpedienteDetail, draftClientes: ExpedienteCliente[]) {
  if (expediente.clientes?.length) return expediente.clientes;
  if (draftClientes.length) return draftClientes;
  return [
    {
      personaId: expediente.personaId,
      esPrincipal: true,
      persona: expediente.persona,
    },
  ];
}

export function ExpedienteClientesSection({
  expediente,
  editClientes,
  token,
  saving,
  draftClientes,
  draftPrincipalId,
  onToggleEdit,
  onDraftChange,
  onSave,
  onAuthError,
}: ExpedienteClientesSectionProps) {
  const visibles = clientesVisibles(expediente, draftClientes);
  const principal = visibles.find((item) => item.esPrincipal);

  return (
    <section className="overflow-hidden rounded-md border border-border bg-bg-card shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-bg-page/40 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-text-primary">Clientes del expediente</h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            {visibles.length} vinculado{visibles.length === 1 ? "" : "s"}
            {principal ? ` · Principal: ${personaDisplayName(principal.persona)}` : ""}
          </p>
        </div>
        <ButtonOutline type="button" className="w-fit shrink-0" onClick={onToggleEdit} disabled={saving}>
          {editClientes ? "Cancelar" : "Editar"}
        </ButtonOutline>
      </div>

      <div className="p-4">
        {editClientes && token ? (
          <div className="flex flex-col gap-5">
            <ExpedienteClientesEditor
              token={token}
              clientes={toPersonaRecords(draftClientes)}
              principalId={draftPrincipalId}
              onChange={(next, principal) => onDraftChange(fromPersonaRecords(next, principal), principal)}
              onAuthError={onAuthError}
              emptyHint="Agregá al menos un cliente al expediente."
            />
            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
              <ButtonOutline type="button" className="w-full sm:w-auto" onClick={onToggleEdit} disabled={saving}>
                Cancelar
              </ButtonOutline>
              <ButtonPrimary
                type="button"
                className="w-full sm:w-auto"
                disabled={saving || draftClientes.length === 0 || !draftPrincipalId}
                onClick={onSave}
              >
                {saving ? "Guardando…" : "Guardar cambios"}
              </ButtonPrimary>
            </div>
          </div>
        ) : (
          <ExpedienteClientesList
            clientes={visibles}
            emptyHint="Todavía no hay clientes vinculados a este expediente."
          />
        )}
      </div>
    </section>
  );
}
