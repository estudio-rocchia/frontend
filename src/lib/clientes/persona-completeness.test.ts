import { describe, expect, it } from "vitest";

import { personaFaltantes, personaFichaIncompleta } from "@/lib/clientes/persona-completeness";

describe("personaFichaIncompleta", () => {
  it("marca incompleta sin id ni contacto", () => {
    expect(
      personaFichaIncompleta({
        nombre: "Ana",
        apellido: "Pérez",
      }),
    ).toBe(true);
    expect(personaFaltantes({ nombre: "Ana", apellido: "Pérez" })).toEqual([
      "DNI o CUIL",
      "teléfono o email",
    ]);
  });

  it("marca completa con id y contacto", () => {
    expect(
      personaFichaIncompleta({
        nombre: "Ana",
        apellido: "Pérez",
        numeroDocumento: "30111222",
        phone: "+5491122334455",
      }),
    ).toBe(false);
  });
});
