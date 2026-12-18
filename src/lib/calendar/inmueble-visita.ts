import { buildInmuebleDireccion } from "@/lib/inmuebles/direccion";
import type { CitaDetail, CitaInmuebleSummary, CitaInmuebleVisitaOption } from "@/lib/api/types";

export function foldSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

export function splitSearchWords(q: string): string[] {
  return foldSearchText(q).split(/\s+/).filter(Boolean);
}

export function formatCitaInmuebleOptionLabel(
  inmueble: Pick<
    CitaInmuebleSummary,
    "code" | "calle" | "numero" | "referencia" | "direccion"
  >,
): string {
  const calleBase = inmueble.calle?.trim() || inmueble.direccion?.trim() || "";
  const calleLine = buildInmuebleDireccion({
    calle: calleBase,
    numero: inmueble.numero ?? undefined,
  });
  const referencia = inmueble.referencia?.trim() || null;
  const referenciaVisible =
    referencia && !foldSearchText(calleLine).includes(foldSearchText(referencia)) ? referencia : null;
  const ubicacion = [calleLine, referenciaVisible].filter(Boolean).join(" — ");
  return ubicacion ? `${inmueble.code} — ${ubicacion}` : inmueble.code;
}

export function citaInmuebleVisitaSearchText(item: CitaInmuebleVisitaOption): string {
  return [
    item.code,
    item.calle,
    item.numero,
    item.referencia,
    item.title,
    item.direccion,
    item.displayLabel,
    ...item.propietarios,
  ]
    .filter((part) => part?.trim())
    .join(" ");
}

export function matchesCitaInmuebleSearch(item: CitaInmuebleVisitaOption, query: string): boolean {
  const words = splitSearchWords(query);
  if (words.length === 0) return true;
  const haystack = foldSearchText(citaInmuebleVisitaSearchText(item));
  return words.every((word) => haystack.includes(word));
}

export function citaInmueblesVisitLines(cita: CitaDetail): string[] {
  if (cita.tipo !== "visita_inmueble") return [];
  const lines = (cita.inmuebles ?? []).map((item) => formatCitaInmuebleOptionLabel(item));
  if (cita.inmuebleOtro?.trim()) {
    lines.push(`Otro: ${cita.inmuebleOtro.trim()}`);
  }
  return lines;
}