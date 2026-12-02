"use client";

import { Star, UserPlus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { CrearClienteModal } from "@/components/clientes/CrearClienteModal";
import { FichaIncompletaHint } from "@/components/clientes/FichaIncompletaBanner";
import { ButtonOutline } from "@/components/ui/Button";
import { ApiError, fetchPersonas } from "@/lib/api";
import type { PersonaRecord } from "@/lib/api/types";
import { personaFichaIncompleta } from "@/lib/clientes/persona-completeness";
import { personaDisplayName } from "@/lib/format";
import { formInputClass, interactiveFocusClass } from "@/lib/ui/interactive-focus";
import type { ExpedienteCliente, PersonaJuridico } from "@/lib/juridico/model";

type ExpedienteClientesEditorProps = {
  token: string;
  clientes: PersonaRecord[];
  principalId: number | null;
  onChange: (clientes: PersonaRecord[], principalId: number) => void;
  onAuthError?: () => void;
  emptyHint?: string;
  /** En modales: sin títulos duplicados y espaciado más compacto. */
  variant?: "standalone" | "embedded";
};

function sortPersonas(clientes: PersonaRecord[], principalId: number | null) {
  return [...clientes].sort((a, b) => {
    if (principalId !== null) {
      if (a.id === principalId) return -1;
      if (b.id === principalId) return 1;
    }
    return personaDisplayName(a).localeCompare(personaDisplayName(b), "es");
  });
}

export function sortExpedienteClientes(clientes: ExpedienteCliente[]) {
  return [...clientes].sort((a, b) => {
    if (a.esPrincipal !== b.esPrincipal) return a.esPrincipal ? -1 : 1;
    return personaDisplayName(a.persona).localeCompare(personaDisplayName(b.persona), "es");
  });
}

function clienteMetaLinea(persona: PersonaJuridico | PersonaRecord): string | null {
  const partes = [
    persona.numeroDocumento?.trim() ? `DNI ${persona.numeroDocumento.trim()}` : null,
    "email" in persona && persona.email?.trim() ? persona.email.trim() : null,
    "phone" in persona && persona.phone?.trim() ? persona.phone.trim() : null,
  ].filter(Boolean);
  return partes.length > 0 ? partes.join(" · ") : null;
}

type ClienteVinculadoRowProps = {
  nombre: string;
  meta: string | null;
  esPrincipal: boolean;
  incompleta: boolean;
  persona: PersonaJuridico | PersonaRecord;
  editable?: boolean;
  onMarcarPrincipal?: () => void;
  onQuitar?: () => void;
  hideIncompletaHint?: boolean;
};

function ClienteVinculadoRow({
  nombre,
  meta,
  esPrincipal,
  incompleta,
  persona,
  editable = false,
  onMarcarPrincipal,
  onQuitar,
  hideIncompletaHint = false,
}: ClienteVinculadoRowProps) {
  return (
    <li
      className={`flex items-center justify-between gap-3 rounded-sm border px-3 py-2.5 ${
        esPrincipal ? "border-primary/40 bg-primary-soft/60" : "border-border bg-bg-card"
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-semibold text-text-primary">{nombre}</p>
          {esPrincipal ? (
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-bg-card">
              Principal
            </span>
          ) : null}
        </div>
        {meta ? <p className="mt-0.5 truncate text-xs text-text-secondary">{meta}</p> : null}
        {incompleta && !hideIncompletaHint ? (
          <div className="mt-1">
            <FichaIncompletaHint persona={persona} />
          </div>
        ) : null}
      </div>
      {editable ? (
        <div className="flex shrink-0 items-center gap-0.5">
          {!esPrincipal ? (
            <button
              type="button"
              title="Marcar como principal"
              aria-label={`Marcar ${nombre} como principal`}
              className={`rounded-sm p-2 text-text-secondary hover:bg-bg-page hover:text-primary ${interactiveFocusClass}`}
              onClick={onMarcarPrincipal}
            >
              <Star className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
          <button
            type="button"
            aria-label={`Quitar ${nombre}`}
            className={`rounded-sm p-2 text-text-secondary hover:bg-bg-page hover:text-danger ${interactiveFocusClass}`}
            onClick={onQuitar}
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </li>
  );
}

export function ExpedienteClientesList({
  clientes,
  editable = false,
  onMarcarPrincipal,
  onQuitar,
  emptyHint = "Sin clientes vinculados.",
}: {
  clientes: ExpedienteCliente[];
  editable?: boolean;
  onMarcarPrincipal?: (personaId: number) => void;
  onQuitar?: (personaId: number) => void;
  emptyHint?: string;
}) {
  const ordenados = useMemo(() => sortExpedienteClientes(clientes), [clientes]);
  if (ordenados.length === 0) {
    return (
      <p className="rounded-sm border border-dashed border-border bg-bg-page/50 px-4 py-6 text-center text-sm text-text-secondary">
        {emptyHint}
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {ordenados.map((item) => (
        <ClienteVinculadoRow
          key={item.personaId}
          nombre={personaDisplayName(item.persona)}
          meta={clienteMetaLinea(item.persona)}
          esPrincipal={item.esPrincipal}
          incompleta={personaFichaIncompleta(item.persona)}
          persona={item.persona}
          editable={editable}
          onMarcarPrincipal={onMarcarPrincipal ? () => onMarcarPrincipal(item.personaId) : undefined}
          onQuitar={onQuitar ? () => onQuitar(item.personaId) : undefined}
        />
      ))}
    </ul>
  );
}

export function ExpedienteClientesEditor({
  token,
  clientes,
  principalId,
  onChange,
  onAuthError,
  emptyHint = "Agregá al menos un cliente.",
  variant = "standalone",
}: ExpedienteClientesEditorProps) {
  const embedded = variant === "embedded";
  const vinculadosLabel = embedded ? "En el expediente" : "Vinculados";
  const agregarLabel = embedded ? "Buscar o crear cliente" : "Agregar cliente";
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [resultados, setResultados] = useState<PersonaRecord[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [crearClienteOpen, setCrearClienteOpen] = useState(false);

  const clientesOrdenados = useMemo(() => sortPersonas(clientes, principalId), [clientes, principalId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!token || debouncedQuery.trim().length < 2) {
      setResultados([]);
      setBuscando(false);
      return;
    }
    let active = true;
    setBuscando(true);
    void fetchPersonas(token, { q: debouncedQuery.trim(), limit: 8 })
      .then((page) => {
        if (active) setResultados(page.items);
      })
      .catch((err) => {
        if (active) setResultados([]);
        if (err instanceof ApiError && err.status === 401) onAuthError?.();
      })
      .finally(() => {
        if (active) setBuscando(false);
      });
    return () => {
      active = false;
    };
  }, [token, debouncedQuery, onAuthError]);

  function agregar(persona: PersonaRecord) {
    if (clientes.some((item) => item.id === persona.id)) return;
    const next = [...clientes, persona];
    const nextPrincipal = principalId ?? persona.id;
    onChange(next, nextPrincipal);
    setQuery("");
    setResultados([]);
  }

  function quitar(personaId: number) {
    const next = clientes.filter((item) => item.id !== personaId);
    if (next.length === 0) {
      onChange([], 0);
      return;
    }
    const nextPrincipal = principalId === personaId ? next[0]!.id : principalId ?? next[0]!.id;
    onChange(next, nextPrincipal);
  }

  function marcarPrincipal(personaId: number) {
    if (!clientes.some((item) => item.id === personaId)) return;
    onChange(clientes, personaId);
  }

  const sinResultados =
    debouncedQuery.trim().length >= 2 &&
    query.trim() === debouncedQuery.trim() &&
    !buscando &&
    resultados.length === 0;

  return (
    <div className={`flex flex-col ${embedded ? "gap-4" : "gap-5"}`}>
      <div className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h4
            className={
              embedded
                ? "text-xs font-semibold text-text-primary"
                : "text-[11px] font-semibold uppercase tracking-wide text-text-secondary"
            }
          >
            {vinculadosLabel}
          </h4>
          {!embedded ? <span className="text-xs tabular-nums text-text-secondary">{clientes.length}</span> : null}
        </div>
        {clientes.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {clientesOrdenados.map((persona) => {
              const esPrincipal = principalId === persona.id;
              return (
                <ClienteVinculadoRow
                  key={persona.id}
                  nombre={personaDisplayName(persona)}
                  meta={clienteMetaLinea(persona)}
                  esPrincipal={esPrincipal}
                  incompleta={personaFichaIncompleta(persona)}
                  persona={persona}
                  editable
                  onMarcarPrincipal={() => marcarPrincipal(persona.id)}
                  onQuitar={() => quitar(persona.id)}
                />
              );
            })}
          </ul>
        ) : (
          <p className="rounded-sm border border-dashed border-border bg-bg-page/50 px-4 py-6 text-center text-sm text-text-secondary">
            {emptyHint}
          </p>
        )}
      </div>

      <div className={embedded ? "border-t border-border/70" : "border-t border-border"} aria-hidden />

      <div className="flex flex-col gap-3">
        <h4
          className={
            embedded
              ? "text-xs font-semibold text-text-primary"
              : "text-[11px] font-semibold uppercase tracking-wide text-text-secondary"
          }
        >
          {agregarLabel}
        </h4>
        <label className="flex flex-col gap-1.5">
          <span className="sr-only">Buscar cliente</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nombre o DNI"
            className={`${formInputClass} w-full`}
          />
          {query.trim().length === 1 ? (
            <span className="text-xs text-text-secondary">Escribí al menos 2 letras.</span>
          ) : null}
          {query.trim().length >= 2 && query.trim() !== debouncedQuery.trim() ? (
            <span className="text-xs text-text-secondary" role="status">
              Buscando…
            </span>
          ) : null}
          {sinResultados ? (
            <span className="text-xs text-text-secondary">
              No hay coincidencias. Creá uno nuevo con el botón de abajo.
            </span>
          ) : null}
        </label>

        {resultados.length > 0 ? (
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-medium uppercase tracking-wide text-text-secondary">Resultados</span>
            <ul className="overflow-hidden rounded-sm border border-border">
              {resultados.map((persona) => (
                <li key={persona.id} className="border-b border-border last:border-0">
                  <button
                    type="button"
                    className={`min-h-11 w-full px-3 py-2.5 text-left text-sm text-text-primary hover:bg-bg-page ${interactiveFocusClass}`}
                    onClick={() => agregar(persona)}
                  >
                    <span className="font-medium">{personaDisplayName(persona)}</span>
                    {persona.numeroDocumento ? (
                      <span className="ml-1 text-text-secondary">· {persona.numeroDocumento}</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <ButtonOutline type="button" className="w-full gap-2 sm:w-fit" onClick={() => setCrearClienteOpen(true)}>
          <UserPlus className="h-4 w-4" aria-hidden />
          Cliente nuevo
        </ButtonOutline>
      </div>

      <CrearClienteModal
        open={crearClienteOpen}
        onClose={() => setCrearClienteOpen(false)}
        token={token}
        modo="rapido"
        vinculoDefault="Jurídico"
        onCreated={(persona) => {
          setCrearClienteOpen(false);
          agregar(persona);
        }}
        onAuthError={() => onAuthError?.()}
      />
    </div>
  );
}