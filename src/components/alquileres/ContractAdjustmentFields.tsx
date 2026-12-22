"use client";

import { ChipToggle, FormField } from "@/components/ui/FormLayout";
import type { AdjustmentIndex } from "@/data/alquileres-contract-details";
import {
  ADJUSTMENT_INDEX_CHIP_OPTIONS,
  adjustmentIndexLabel,
  isPublishedAdjustmentIndex,
} from "@/lib/rental-adjustment";
import { FrecuenciaAjusteSelector } from "@/components/alquileres/FrecuenciaAjusteSelector";

export type ContractAdjustmentValue = {
  index: AdjustmentIndex;
  frecuenciaAjusteMeses: number;
  notasIndice: string;
};

export function ContractAdjustmentFields({
  value,
  onChange,
  locked = false,
}: {
  value: ContractAdjustmentValue;
  onChange: (patch: Partial<ContractAdjustmentValue>) => void;
  /** @deprecated Opciones extra en chips; usar «Otro» para frecuencias personalizadas. */
  frecuenciaOptions?: number[];
  locked?: boolean;
}) {
  const showAgreementNotes = !isPublishedAdjustmentIndex(value.index);

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-semibold text-text-secondary">Índice de ajuste</span>
        <ChipToggle
          options={ADJUSTMENT_INDEX_CHIP_OPTIONS.map(adjustmentIndexLabel)}
          value={adjustmentIndexLabel(value.index)}
          onChange={(label) => {
            if (locked) return;
            const next = ADJUSTMENT_INDEX_CHIP_OPTIONS.find(
              (item) => adjustmentIndexLabel(item) === label,
            );
            if (next) onChange({ index: next });
          }}
        />
        {showAgreementNotes ? (
          <p className="text-[12px] text-text-secondary">
            El monto de cada actualización se define de común acuerdo entre las partes al momento
            del ajuste.
          </p>
        ) : null}
      </div>
      {showAgreementNotes ? (
        <FormField
          label="Notas del acuerdo (opcional)"
          value={value.notasIndice}
          onChange={(notasIndice) => {
            if (!locked) onChange({ notasIndice });
          }}
          placeholder="Ej. 10% cada 4 meses según boleto"
        />
      ) : null}
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-semibold text-text-secondary">Frecuencia de ajuste</span>
        <FrecuenciaAjusteSelector
          value={value.frecuenciaAjusteMeses}
          onChange={(frecuenciaAjusteMeses) => {
            if (locked) return;
            onChange({ frecuenciaAjusteMeses });
          }}
          disabled={locked}
        />
      </div>
    </>
  );
}