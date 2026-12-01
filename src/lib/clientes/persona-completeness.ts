import type { PersonaFichaCardPersona } from "@/components/clientes/PersonaFichaCard";

export type PersonaCompletenessInput = PersonaFichaCardPersona;

export function personaFaltantes(persona: PersonaCompletenessInput): string[] {
  const faltantes: string[] = [];
  const tieneId = Boolean(persona.numeroDocumento?.trim() || persona.cuit?.trim());
  const tieneContacto = Boolean(persona.email?.trim() || persona.phone?.trim());
  if (!tieneId) faltantes.push("DNI o CUIL");
  if (!tieneContacto) faltantes.push("teléfono o email");
  return faltantes;
}

export function personaFichaIncompleta(persona: PersonaCompletenessInput): boolean {
  return personaFaltantes(persona).length > 0;
}

export function personaFaltantesLabel(persona: PersonaCompletenessInput): string {
  return personaFaltantes(persona).join(", ");
}
