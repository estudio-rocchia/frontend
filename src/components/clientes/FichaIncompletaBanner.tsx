"use client";

import Link from "next/link";

import type { PersonaCompletenessInput } from "@/lib/clientes/persona-completeness";
import { personaFaltantes, personaFichaIncompleta } from "@/lib/clientes/persona-completeness";
import { personaDisplayName } from "@/lib/format";

type FichaIncompletaBannerProps = {
  persona: PersonaCompletenessInput;
  /** Si se omite, se usa el nombre visible de la persona. */
  nombre?: string;
  onCompletar?: () => void;
  className?: string;
};

export type FichaIncompletaItem = {
  persona: PersonaCompletenessInput;
  nombre?: string;
  personaId?: number;
};

export function FichaIncompletaBanner({
  persona,
  nombre,
  onCompletar,
  className = "",
}: FichaIncompletaBannerProps) {
  if (!personaFichaIncompleta(persona)) return null;
  const faltantes = personaFaltantes(persona);
  const etiqueta = nombre?.trim() || personaDisplayName(persona);
  return (
    <div
      className={`flex flex-col gap-2 rounded-md border border-warning/40 bg-warning-bg px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${className}`}
      role="status"
    >
      <p className="text-sm text-text-primary">
        <span className="font-semibold">Ficha incompleta</span>
        {etiqueta ? (
          <>
            {" — "}
            <span className="font-semibold">{etiqueta}</span>
            {": faltan "}
          </>
        ) : (
          " — Faltan: "
        )}
        {faltantes.join(", ")}.
      </p>
      {onCompletar ? (
        <button
          type="button"
          onClick={onCompletar}
          className="shrink-0 text-sm font-semibold text-primary hover:underline"
        >
          Completar datos
        </button>
      ) : null}
    </div>
  );
}

export function FichasIncompletasBanner({
  items,
  className = "",
}: {
  items: FichaIncompletaItem[];
  className?: string;
}) {
  const incompletas = items
    .filter((item) => personaFichaIncompleta(item.persona))
    .map((item) => ({
      key: item.personaId ?? item.nombre?.trim() ?? personaDisplayName(item.persona),
      personaId: item.personaId,
      nombre: item.nombre?.trim() || personaDisplayName(item.persona),
      faltantes: personaFaltantes(item.persona),
    }));

  if (incompletas.length === 0) return null;

  return (
    <div
      className={`flex flex-col gap-2 rounded-md border border-warning/40 bg-warning-bg px-4 py-3 ${className}`}
      role="status"
    >
      <p className="text-sm font-semibold text-text-primary">
        {incompletas.length === 1 ? "Ficha incompleta" : "Fichas incompletas"}
      </p>
      <ul className="flex flex-col gap-1 text-sm text-text-primary">
        {incompletas.map((item) => (
          <li key={item.key} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span>
              <span className="font-semibold">{item.nombre}</span>
              {": faltan "}
              {item.faltantes.join(", ")}.
            </span>
            {item.personaId ? (
              <Link
                href={`/clientes/${item.personaId}`}
                className="shrink-0 text-sm font-semibold text-primary hover:underline"
              >
                Completar datos
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FichaIncompletaHint({ persona }: { persona: PersonaCompletenessInput }) {
  if (!personaFichaIncompleta(persona)) return null;
  return (
    <span className="text-[11px] text-warning" title={`Faltan: ${personaFaltantes(persona).join(", ")}`}>
      Ficha incompleta
    </span>
  );
}
