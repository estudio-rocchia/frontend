"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search as SearchIcon, X } from "lucide-react";

import { ComboBox, ComboBoxItem } from "@/components/base/combobox/combobox";
import { fetchCitaInmueblesVisita } from "@/lib/api";
import type { CitaInmuebleVisitaOption } from "@/lib/api/types";
import {
  formatCitaInmuebleOptionLabel,
  matchesCitaInmuebleSearch,
} from "@/lib/calendar/inmueble-visita";
import { formInputClass, interactiveFocusClass } from "@/lib/ui/interactive-focus";
import { cx } from "@/utils/cx";

const MIN_SEARCH_LEN = 2;
const OTRO_ID = "__otro__";
/** Viewport for three 32px rows with 4px gaps between them (32×3 + 4×2). */
const SELECTED_LIST_MAX_HEIGHT = "104px";
const POPOVER_EDGE_PADDING = 16;
const POPOVER_OFFSET = 8;

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function findOtroScrollContainer(input: HTMLElement) {
  const dialog = input.closest(".rocchia-dialog");
  if (dialog) {
    return {
      body: dialog.querySelector<HTMLElement>(".overflow-y-auto.min-h-0"),
      footer: dialog.querySelector("footer"),
    };
  }
  const drawer = input.closest("aside[role='dialog']");
  if (drawer) {
    return {
      body: drawer.querySelector<HTMLElement>(".overflow-y-auto"),
      footer: drawer.querySelector("footer"),
    };
  }
  return null;
}

function scrollOtroFieldIntoView(input: HTMLInputElement | null | undefined) {
  if (!input) return;
  const container = findOtroScrollContainer(input);
  const padding = 12;

  const adjustBody = () => {
    const footerTop =
      container?.footer?.getBoundingClientRect().top ?? window.innerHeight;
    const body = container?.body;
    if (!body) return;
    const rect = input.getBoundingClientRect();
    if (rect.bottom > footerTop - padding) {
      body.scrollTop += rect.bottom - (footerTop - padding);
    }
    const bodyRect = body.getBoundingClientRect();
    const after = input.getBoundingClientRect();
    if (after.top < bodyRect.top + padding) {
      body.scrollTop -= bodyRect.top + padding - after.top;
    }
  };

  input.scrollIntoView({ block: "nearest", behavior: "instant" });
  adjustBody();
  window.requestAnimationFrame(adjustBody);
}

function measurePopoverMaxHeight(triggerRoot: HTMLElement | null): number | undefined {
  const trigger = triggerRoot?.querySelector<HTMLElement>('[role="combobox"]');
  if (!trigger) return undefined;
  const triggerRect = trigger.getBoundingClientRect();
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  const available =
    viewportHeight - triggerRect.bottom - POPOVER_OFFSET - POPOVER_EDGE_PADDING;
  return available > 120 ? Math.floor(available) : 120;
}

export function CitaInmueblesField({
  token,
  selectedIds,
  onSelectedIdsChange,
  showOtro,
  onShowOtroChange,
  inmuebleOtro,
  onInmuebleOtroChange,
  disabled,
}: {
  token: string;
  selectedIds: number[];
  onSelectedIdsChange: (ids: number[]) => void;
  showOtro: boolean;
  onShowOtroChange: (show: boolean) => void;
  inmuebleOtro: string;
  onInmuebleOtroChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [isComboOpen, setIsComboOpen] = useState(false);
  const [popoverMaxHeight, setPopoverMaxHeight] = useState<number | undefined>();
  const [catalog, setCatalog] = useState<CitaInmuebleVisitaOption[]>([]);
  const [selectedById, setSelectedById] = useState<Map<number, CitaInmuebleVisitaOption>>(
    () => new Map(),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fieldRootRef = useRef<HTMLDivElement>(null);
  const otroInputRef = useRef<HTMLInputElement>(null);
  const debouncedQuery = useDebouncedValue(query, 250);

  const rememberSelected = useCallback((items: CitaInmuebleVisitaOption[]) => {
    setSelectedById((prev) => {
      let changed = false;
      const next = new Map(prev);
      for (const item of items) {
        if (!selectedIds.includes(item.id)) continue;
        const existing = next.get(item.id);
        if (
          !existing ||
          existing.code !== item.code ||
          existing.calle !== item.calle ||
          existing.direccion !== item.direccion
        ) {
          next.set(item.id, item);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [selectedIds]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setLoading(true);
        setError(null);
      }
    });
    void fetchCitaInmueblesVisita(token, {
      q: debouncedQuery.trim().length >= MIN_SEARCH_LEN ? debouncedQuery.trim() : undefined,
      includeIds: selectedIds,
    })
      .then((res) => {
        if (!cancelled) {
          setCatalog(res.items);
          rememberSelected(res.items);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCatalog([]);
          setError("No se pudieron cargar los inmuebles.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, debouncedQuery, selectedIds, rememberSelected]);

  const selectedItems = useMemo(
    () =>
      selectedIds
        .map((id) => selectedById.get(id))
        .filter((item): item is CitaInmuebleVisitaOption => item != null),
    [selectedById, selectedIds],
  );

  const hiddenSelectedCount = Math.max(0, selectedItems.length - 3);

  const selectableItems = useMemo(() => {
    const selected = new Set(selectedIds);
    const items = catalog.filter((item) => !selected.has(item.id));
    if (!debouncedQuery.trim() || debouncedQuery.trim().length < MIN_SEARCH_LEN) {
      return items;
    }
    return items.filter((item) => matchesCitaInmuebleSearch(item, debouncedQuery));
  }, [catalog, debouncedQuery, selectedIds]);

  const comboItems = useMemo(() => {
    const items: Array<CitaInmuebleVisitaOption | { id: typeof OTRO_ID; label: "Otro" }> = [
      ...selectableItems,
    ];
    if (!showOtro) {
      items.unshift({ id: OTRO_ID, label: "Otro" });
    }
    return items;
  }, [selectableItems, showOtro]);

  function closeCombo() {
    setIsComboOpen(false);
    setQuery("");
    window.requestAnimationFrame(() => {
      const input = document.querySelector<HTMLInputElement>(
        '[data-cita-inmuebles-search] input',
      );
      input?.blur();
    });
  }

  function addInmueble(id: number) {
    if (selectedIds.includes(id)) return;
    const item = catalog.find((row) => row.id === id);
    if (item) {
      setSelectedById((prev) => new Map(prev).set(id, item));
    }
    onSelectedIdsChange([...selectedIds, id]);
    closeCombo();
  }

  function removeInmueble(id: number) {
    setSelectedById((prev) => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
    onSelectedIdsChange(selectedIds.filter((item) => item !== id));
  }

  function selectOtro() {
    onShowOtroChange(true);
    setIsComboOpen(false);
    setQuery("");
    window.requestAnimationFrame(() => {
      const input = otroInputRef.current;
      input?.focus();
      scrollOtroFieldIntoView(input);
    });
  }

  useEffect(() => {
    if (!showOtro) return;
    const input = otroInputRef.current;
    window.requestAnimationFrame(() => {
      input?.focus();
      scrollOtroFieldIntoView(input);
    });
  }, [showOtro]);

  function handleComboOpenChange(open: boolean) {
    if (open) {
      setPopoverMaxHeight(measurePopoverMaxHeight(fieldRootRef.current));
    }
    setIsComboOpen(open);
  }

  return (
    <div ref={fieldRootRef} className="flex flex-col gap-3">
      {!disabled ? (
        <ComboBox
          data-cita-inmuebles-search
          inputValue={query}
          onInputChange={setQuery}
          items={comboItems}
          selectedKey={null}
          isOpen={isComboOpen}
          onOpenChange={handleComboOpenChange}
          onSelectionChange={(key) => {
            if (key == null) return;
            if (String(key) === OTRO_ID) {
              selectOtro();
              return;
            }
            addInmueble(Number(key));
          }}
          defaultFilter={() => true}
          menuTrigger="focus"
          allowsEmptyCollection
          placeholder="Buscar por código, calle, referencia o propietario…"
          leadingIcon={SearchIcon}
          popoverShouldFlip={false}
          popoverPlacement="bottom start"
          popoverMaxHeight={popoverMaxHeight}
          listFillsPopover
          listFitToOptionSpans
          listSnapToItems
          listShowScrollFade={false}
          emptyMessage={
            loading
              ? "Cargando…"
              : debouncedQuery.trim().length > 0 && debouncedQuery.trim().length < MIN_SEARCH_LEN
                ? `Escribí al menos ${MIN_SEARCH_LEN} caracteres`
                : "Sin resultados"
          }
          isDisabled={disabled}
        >
          {(item) => {
            if ("label" in item && item.id === OTRO_ID) {
              return (
                <ComboBoxItem key={OTRO_ID} id={OTRO_ID} textValue="Otro">
                  <span className="font-medium text-primary">Otro</span>
                </ComboBoxItem>
              );
            }
            const inmueble = item as CitaInmuebleVisitaOption;
            const label = formatCitaInmuebleOptionLabel(inmueble);
            const owners = inmueble.propietarios.join(" · ");
            return (
              <ComboBoxItem key={inmueble.id} id={String(inmueble.id)} textValue={label}>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[13px] font-medium text-text-primary">{label}</span>
                  {owners ? (
                    <span className="text-[11px] text-text-secondary">{owners}</span>
                  ) : null}
                </span>
              </ComboBoxItem>
            );
          }}
        </ComboBox>
      ) : null}

      {selectedItems.length > 0 ? (
        <div className="flex flex-col gap-1">
          <div
            className="overflow-hidden"
            style={
              selectedItems.length > 3
                ? { height: SELECTED_LIST_MAX_HEIGHT }
                : undefined
            }
          >
            <ul
              className={cx(
                "m-0 flex list-none flex-col gap-1 overscroll-contain p-0",
                selectedItems.length > 3 ? "h-full overflow-y-auto" : "overflow-y-auto",
              )}
              style={
                selectedItems.length > 3 ? undefined : { maxHeight: SELECTED_LIST_MAX_HEIGHT }
              }
            >
              {selectedItems.map((item) => {
                const label = formatCitaInmuebleOptionLabel(item);
                return (
                  <li
                    key={item.id}
                    className="flex h-8 max-h-8 min-h-8 min-w-0 shrink-0 items-center gap-2 rounded-md border border-border bg-bg-page px-2 box-border"
                  >
                    <span className="min-w-0 flex-1 truncate text-[12px] leading-none text-text-primary">
                      {label}
                    </span>
                    {!disabled ? (
                      <button
                        type="button"
                        onClick={() => removeInmueble(item.id)}
                        className={cx(
                          "shrink-0 rounded-sm p-0.5 text-text-secondary hover:text-text-primary",
                          interactiveFocusClass,
                        )}
                        aria-label={`Quitar ${label}`}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
          {hiddenSelectedCount > 0 ? (
            <p className="text-[11px] font-medium text-text-secondary" aria-live="polite">
              +{hiddenSelectedCount} más
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? <p className="text-xs text-danger">{error}</p> : null}

      {showOtro ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-text-secondary">Otro inmueble</span>
            {!disabled ? (
              <button
                type="button"
                onClick={() => {
                  onShowOtroChange(false);
                  onInmuebleOtroChange("");
                }}
                className={cx(
                  "text-[11px] font-medium text-text-secondary hover:text-text-primary",
                  interactiveFocusClass,
                )}
              >
                Quitar
              </button>
            ) : null}
          </div>
          <input
            ref={otroInputRef}
            className={formInputClass}
            value={inmuebleOtro}
            onChange={(e) => onInmuebleOtroChange(e.target.value)}
            placeholder="Descripción o dirección del inmueble"
            disabled={disabled}
          />
        </div>
      ) : null}
    </div>
  );
}