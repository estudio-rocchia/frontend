"use client";

import { useEffect, useId, useState } from "react";

import { ChipToggle, FormField } from "@/components/ui/FormLayout";
import {
  FRECUENCIA_AJUSTE_MAX_MESES,
  FRECUENCIA_AJUSTE_MIN_MESES,
  FRECUENCIAS_AJUSTE,
  formatFrecuenciaAjusteLabel,
  isCustomFrecuenciaAjusteMeses,
  isPresetFrecuenciaAjuste,
  parseFrecuenciaAjusteMeses,
} from "@/lib/rental-adjustment";

const OTRO_CHIP = "Otro";

function presetChipLabel(meses: number): string {
  return `${meses} meses`;
}

export function FrecuenciaAjusteSelector({
  value,
  onChange,
  disabled = false,
}: {
  value: number;
  onChange: (meses: number) => void;
  disabled?: boolean;
}) {
  const inputId = useId();
  const [otroMode, setOtroMode] = useState(() => isCustomFrecuenciaAjusteMeses(value));
  const [otroDraft, setOtroDraft] = useState(() =>
    isCustomFrecuenciaAjusteMeses(value) ? String(value) : "",
  );
  const [presetRedirectNote, setPresetRedirectNote] = useState<string | null>(null);

  useEffect(() => {
    if (isCustomFrecuenciaAjusteMeses(value)) {
      setOtroMode(true);
      setOtroDraft(String(value));
    }
  }, [value]);

  const chipValue = otroMode ? OTRO_CHIP : presetChipLabel(value);
  const chipOptions = [...FRECUENCIAS_AJUSTE.map(presetChipLabel), OTRO_CHIP];
  const parsedOtro = parseFrecuenciaAjusteMeses(otroDraft);
  const otroIsPreset = parsedOtro !== null && isPresetFrecuenciaAjuste(parsedOtro);
  const otroIsValidCustom = parsedOtro !== null && isCustomFrecuenciaAjusteMeses(parsedOtro);

  function selectPreset(meses: number) {
    setOtroMode(false);
    setOtroDraft("");
    setPresetRedirectNote(null);
    onChange(meses);
  }

  function openOtroMode() {
    setOtroMode(true);
    setPresetRedirectNote(null);
    if (isCustomFrecuenciaAjusteMeses(value)) {
      setOtroDraft(String(value));
    } else {
      setOtroDraft("");
    }
  }

  function commitOtro(raw: string) {
    setOtroDraft(raw);
    setPresetRedirectNote(null);
    const parsed = parseFrecuenciaAjusteMeses(raw);
    if (parsed === null) {
      return;
    }
    if (isPresetFrecuenciaAjuste(parsed)) {
      setPresetRedirectNote(
        `${parsed} meses ya está entre las opciones; usamos esa frecuencia.`,
      );
      selectPreset(parsed);
      return;
    }
    onChange(parsed);
  }

  const helperText = presetRedirectNote
    ? presetRedirectNote
    : otroIsPreset
      ? "Esa cantidad ya está en las opciones de arriba."
      : otroIsValidCustom
        ? formatFrecuenciaAjusteLabel(parsedOtro!)
        : `Entero entre ${FRECUENCIA_AJUSTE_MIN_MESES} y ${FRECUENCIA_AJUSTE_MAX_MESES}, distinto de ${FRECUENCIAS_AJUSTE.join(", ")}`;

  return (
    <div className="flex flex-col gap-2">
      <ChipToggle
        options={chipOptions}
        value={chipValue}
        disabled={disabled}
        onChange={(label) => {
          if (disabled) return;
          if (label === OTRO_CHIP) {
            openOtroMode();
            return;
          }
          const meses = Number.parseInt(label, 10);
          if (Number.isFinite(meses) && isPresetFrecuenciaAjuste(meses)) {
            selectPreset(meses);
          }
        }}
      />
      {otroMode ? (
        <div className="max-w-[12rem]">
          <FormField
            id={inputId}
            label="Cada cuántos meses"
            type="number"
            inputMode="numeric"
            min={FRECUENCIA_AJUSTE_MIN_MESES}
            max={FRECUENCIA_AJUSTE_MAX_MESES}
            step={1}
            value={otroDraft}
            onChange={commitOtro}
            placeholder={`p. ej. 2, 5, 18`}
            disabled={disabled}
            invalid={otroDraft.trim() !== "" && parsedOtro === null}
            error={
              otroDraft.trim() !== "" && parsedOtro === null
                ? `Usá un entero entre ${FRECUENCIA_AJUSTE_MIN_MESES} y ${FRECUENCIA_AJUSTE_MAX_MESES}.`
                : undefined
            }
          />
          <p
            className={`mt-1 text-[11px] ${presetRedirectNote ? "text-primary" : "text-text-secondary"}`}
          >
            {helperText}
          </p>
        </div>
      ) : null}
    </div>
  );
}