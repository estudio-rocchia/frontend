"use client";

import { useEffect, useId, useState } from "react";

import { ChipToggle, FormField } from "@/components/ui/FormLayout";
import {
  FRECUENCIA_AJUSTE_MAX_MESES,
  FRECUENCIA_AJUSTE_MIN_MESES,
  FRECUENCIAS_AJUSTE,
  formatFrecuenciaAjusteLabel,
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
  const otroSelected = !isPresetFrecuenciaAjuste(value);
  const chipValue = otroSelected ? OTRO_CHIP : presetChipLabel(value);
  const [otroDraft, setOtroDraft] = useState(() => (otroSelected ? String(value) : ""));

  useEffect(() => {
    if (!isPresetFrecuenciaAjuste(value)) {
      setOtroDraft(String(value));
    }
  }, [value]);

  const chipOptions = [...FRECUENCIAS_AJUSTE.map(presetChipLabel), OTRO_CHIP];
  const parsedOtro = parseFrecuenciaAjusteMeses(otroDraft);

  function commitOtro(raw: string) {
    setOtroDraft(raw);
    const parsed = parseFrecuenciaAjusteMeses(raw);
    if (parsed !== null) {
      onChange(parsed);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <ChipToggle
        options={chipOptions}
        value={chipValue}
        disabled={disabled}
        onChange={(label) => {
          if (disabled) return;
          if (label === OTRO_CHIP) {
            const seed = parsedOtro ?? (isPresetFrecuenciaAjuste(value) ? FRECUENCIAS_AJUSTE[0] : value);
            setOtroDraft(String(seed));
            onChange(seed);
            return;
          }
          const meses = Number.parseInt(label, 10);
          if (Number.isFinite(meses)) {
            onChange(meses);
          }
        }}
      />
      {otroSelected ? (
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
            placeholder={`${FRECUENCIA_AJUSTE_MIN_MESES}–${FRECUENCIA_AJUSTE_MAX_MESES}`}
            disabled={disabled}
          />
          <p className="mt-1 text-[11px] text-text-secondary">
            {parsedOtro !== null
              ? formatFrecuenciaAjusteLabel(parsedOtro)
              : `Entero entre ${FRECUENCIA_AJUSTE_MIN_MESES} y ${FRECUENCIA_AJUSTE_MAX_MESES}`}
          </p>
        </div>
      ) : null}
    </div>
  );
}
