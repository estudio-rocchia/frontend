"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ComponentType, CSSProperties, ReactNode, Ref, UIEvent } from "react";
import {
  Button as AriaButton,
  ComboBox as AriaComboBox,
  Header as AriaHeader,
  ListBox as AriaListBox,
  ListBoxItem as AriaListBoxItem,
  ListBoxSection as AriaListBoxSection,
  Popover as AriaPopover,
} from "react-aria-components";
import type {
  ComboBoxProps as AriaComboBoxProps,
  ListBoxItemProps as AriaListBoxItemProps,
  ListBoxSectionProps as AriaListBoxSectionProps,
  PopoverProps as AriaPopoverProps,
} from "react-aria-components";
import { RiCheckLine } from "@remixicon/react";
import { MENU_ITEM, MENU_ITEM_ACTIVE, MENU_ITEMS_CONTAINER, MENU_POPOVER_SURFACE } from "@/components/base/dropdown/menu-styles";
import { HintText } from "@/components/base/input/hint-text";
import { InputBase, type InputSize } from "@/components/base/input/input";
import { Label } from "@/components/base/input/label";
import { useDirection } from "@/components/foundations/direction/direction";
import { ChevronDownSmall } from "@/components/foundations/icons/chevrons";
import { ScrollFade, useScrollFade } from "@/components/foundations/scroll-fade/scroll-fade";
import {
  applyListClientHeight,
  computeFittedListHeight,
} from "@/lib/ui/listbox-option-span-height";
import { createListboxScrollSnapOnScroll } from "@/lib/ui/listbox-scroll-snap";
import { useOverlayPortalContainer } from "@/lib/ui/overlay-portal";
import { cx } from "@/utils/cx";

/**
 * ComboBox — a text field that filters a list as you type: pick an assignee,
 * a country, a timezone. Built on React Aria's ComboBox, so the list is a
 * real listbox with arrow-key navigation, typeahead filtering, and
 * screen-reader announcements.
 *
 *   <ComboBox label="Assignee" placeholder="Search people" defaultItems={people}>
 *     {(person) => <ComboBoxItem textValue={person.name}>…</ComboBoxItem>}
 *   </ComboBox>
 *
 * The field is Input's own InputBase (same surface, hover and focus rings,
 * invalid and disabled states), with the toggle in its trailing slot. The
 * list is Select's: the shared menu surface and motion, radius/2lg rows,
 * the hover surface on the focused row, and a check on the selected one. It
 * opens under the whole field at the field's width, rather than under the
 * bare input React Aria would anchor to, and its rows scroll under the
 * shared progressive top blur.
 */

type IconComponent = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

export interface ComboBoxProps<T extends object> extends Omit<AriaComboBoxProps<T>, "children" | "className"> {
  /** Controlled open state for the list popover. */
  isOpen?: boolean;
  /** Uncontrolled initial open state. */
  defaultOpen?: boolean;
  label?: ReactNode;
  /** Help text under the field; shown in the error colour while invalid. */
  hint?: ReactNode;
  placeholder?: string;
  leadingIcon?: IconComponent;
  /** `medium` (default, 36px) or `small` (32px), as Input. */
  size?: InputSize;
  /** Shown in the list when nothing matches. */
  emptyMessage?: ReactNode;
  className?: string;
  /** Classes on the list's popover. */
  popoverClassName?: string;
  /** Flip the popover when near the viewport edge. Default true. */
  popoverShouldFlip?: boolean;
  /** Anchor placement for the popover; default follows React Aria (below the field). */
  popoverPlacement?: AriaPopoverProps["placement"];
  /** Extra classes on the scrollable list (default max height is 240px). */
  listClassName?: string;
  /**
   * Size the list to the popover height React Aria computes from available space
   * below the field (use with `popoverShouldFlip={false}`). Default false.
   */
  listFillsPopover?: boolean;
  /** Cap list height to this many pixels of space below the trigger. */
  popoverMaxHeight?: number;
  /** Extra inline styles on the popover (merged after trigger width). */
  popoverStyle?: CSSProperties;
  /** Progressive top blur while the list scrolls. Default true. */
  listShowScrollFade?: boolean;
  /** Snap scroll positions to whole option rows (proximity). Default false. */
  listSnapToItems?: boolean;
  /**
   * On open and when `items` changes, size the list to the largest option-aligned
   * span that fits below the field (see computeFittedListHeight). Default false.
   */
  listFitToOptionSpans?: boolean;
  children: ReactNode | ((item: T) => ReactNode);
  ref?: Ref<HTMLDivElement>;
}

export function ComboBox<T extends object>({
  label,
  hint,
  placeholder,
  leadingIcon,
  size,
  emptyMessage = "No results",
  className,
  popoverClassName,
  popoverShouldFlip = true,
  popoverPlacement,
  listClassName,
  listFillsPopover = false,
  popoverMaxHeight,
  popoverStyle,
  listShowScrollFade = true,
  listSnapToItems = false,
  listFitToOptionSpans = false,
  children,
  ref,
  ...props
}: ComboBoxProps<T>) {
  const direction = useDirection();
  const overlayPortal = useOverlayPortalContainer();
  const fieldRef = useRef<HTMLDivElement>(null);
  const fade = useScrollFade();
  const queueListboxSnap = useMemo(
    () => (listSnapToItems ? createListboxScrollSnapOnScroll() : null),
    [listSnapToItems],
  );
  const listRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [fieldWidth, setFieldWidth] = useState<number>();
  const [fittedListSize, setFittedListSize] = useState<
    { clientHeight: number; styleHeight: number; popoverHeight: number } | undefined
  >();
  const listLayoutKey = listFitToOptionSpans ? props.items : undefined;
  /** p-2 (16px) + 1px border per edge on the shared menu popover surface. */
  const popoverListChrome = 18;

  function measurePopoverListViewport(list: HTMLElement): number {
    const wrap = list.parentElement;
    if (wrap && wrap.clientHeight > 0) return wrap.clientHeight;
    return Math.max(80, (popoverMaxHeight ?? 400) - popoverListChrome);
  }

  function handleListScroll(event: UIEvent<HTMLElement>) {
    if (listShowScrollFade) fade.onScroll(event);
    queueListboxSnap?.(event.currentTarget);
  }

  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const observer = new ResizeObserver(() => setFieldWidth(field.offsetWidth));
    observer.observe(field);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!listFitToOptionSpans || props.isOpen !== true) {
      setFittedListSize(undefined);
      return;
    }

    const measure = () => {
      const list = listRef.current;
      const popover = popoverRef.current;
      if (!list || !popover) return;

      const previousListHeight = list.style.height;
      const previousPopoverHeight = popover.style.height;
      list.style.height = "";
      if (popoverMaxHeight != null) {
        popover.style.height = `${popoverMaxHeight}px`;
      }

      void popover.offsetHeight;
      const available = measurePopoverListViewport(list);
      const target = computeFittedListHeight(list, available);
      const size = applyListClientHeight(list, target);

      list.style.height = previousListHeight;
      popover.style.height = previousPopoverHeight;

      const chrome = Math.max(
        popoverListChrome,
        popover.offsetHeight - (list.parentElement?.offsetHeight ?? 0),
      );
      const next = {
        ...size,
        popoverHeight: size.styleHeight + chrome,
      };
      setFittedListSize((prev) =>
        prev?.clientHeight === next.clientHeight &&
        prev.styleHeight === next.styleHeight &&
        prev.popoverHeight === next.popoverHeight
          ? prev
          : next,
      );
      list.scrollTop = 0;
    };

    measure();
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [listFitToOptionSpans, props.isOpen, popoverMaxHeight, listLayoutKey, popoverListChrome]);

  return (
    <AriaComboBox
      ref={ref}
      allowsEmptyCollection
      {...props}
      className={cx("group flex flex-col gap-1", className)}
      onOpenChange={(isOpen, trigger) => {
        // Each opening starts the list at the top, so the fade starts hidden.
        if (isOpen) fade.reset();
        props.onOpenChange?.(isOpen, trigger);
      }}
    >
      {({ isOpen, isRequired, isInvalid }) => (
        <>
          {label ? <Label isRequired={isRequired}>{label}</Label> : null}
          <InputBase
            groupRef={fieldRef}
            size={size}
            placeholder={placeholder}
            leadingIcon={leadingIcon}
            trailingAddon={
              <AriaButton
                className={({ isFocusVisible }) =>
                  cx(
                    "-m-1 flex shrink-0 cursor-pointer items-center justify-center rounded-md p-1 text-text-secondary outline-none",
                    isFocusVisible && "ring-2 ring-border-focus-ring",
                  )
                }
              >
                <ChevronDownSmall
                  className={cx("size-4 transition-transform duration-200 ease", isOpen && "rotate-180")}
                />
              </AriaButton>
            }
          />
          {hint ? <HintText isInvalid={isInvalid}>{hint}</HintText> : null}
          <AriaPopover
            ref={popoverRef}
            triggerRef={fieldRef}
            dir={direction}
            offset={8}
            placement={popoverPlacement}
            shouldFlip={popoverShouldFlip}
            maxHeight={popoverMaxHeight}
            containerPadding={16}
            UNSTABLE_portalContainer={overlayPortal}
            style={{
              width: fieldWidth,
              minWidth: fieldWidth,
              maxWidth: fieldWidth,
              ...(listFitToOptionSpans && fittedListSize != null
                ? { height: fittedListSize.popoverHeight }
                : null),
              ...popoverStyle,
            }}
            className={cx(
              MENU_POPOVER_SURFACE,
              "flex flex-col overflow-hidden p-2",
              listFillsPopover &&
                !listFitToOptionSpans &&
                "min-h-0 max-h-[inherit] max-w-none",
              popoverClassName,
            )}
          >
            <div className="relative flex min-h-0 min-w-0 flex-col overflow-hidden">
              <AriaListBox
                ref={listRef}
                onScroll={listShowScrollFade || listSnapToItems ? handleListScroll : undefined}
                renderEmptyState={() => (
                  <div className="px-2 py-2 text-body-medium text-text-tertiary">{emptyMessage}</div>
                )}
                style={
                  listFitToOptionSpans && fittedListSize != null
                    ? {
                        height: `${fittedListSize.styleHeight}px`,
                        maxHeight: Math.max(
                          80,
                          (popoverMaxHeight ?? 400) - popoverListChrome,
                        ),
                      }
                    : undefined
                }
                className={cx(
                  MENU_ITEMS_CONTAINER,
                  listFillsPopover && !listFitToOptionSpans
                    ? "max-h-[inherit] min-h-0 overflow-y-auto overscroll-contain outline-none"
                    : listFitToOptionSpans
                      ? "min-h-0 overflow-y-auto overscroll-contain outline-none"
                      : "max-h-[240px] min-h-0 overflow-y-auto overscroll-contain",
                  listSnapToItems &&
                    !listFitToOptionSpans &&
                    "[scrollbar-gutter:stable]",
                  listClassName,
                )}
              >
                {children}
              </AriaListBox>
              {listShowScrollFade ? <ScrollFade progress={fade.progress} /> : null}
            </div>
          </AriaPopover>
        </>
      )}
    </AriaComboBox>
  );
}

export interface ComboBoxItemProps extends Omit<AriaListBoxItemProps, "children"> {
  children?: ReactNode;
}

/** A row in the list. Content is free-form: an avatar and a name, a flag and a country. */
export function ComboBoxItem({ className, children, ...props }: ComboBoxItemProps) {
  return (
    <AriaListBoxItem
      {...props}
      className={(state) =>
        cx(
          MENU_ITEM,
          "text-body-medium",
          state.isFocused && MENU_ITEM_ACTIVE,
          state.isDisabled && "cursor-not-allowed text-text-disabled",
          typeof className === "function" ? className(state) : className,
        )
      }
    >
      {({ isSelected }) => (
        <>
          <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
          {isSelected ? <RiCheckLine className="size-4 shrink-0 text-accent-500" aria-hidden /> : null}
        </>
      )}
    </AriaListBoxItem>
  );
}

export interface ComboBoxSectionProps<T extends object> extends Omit<AriaListBoxSectionProps<T>, "className" | "children"> {
  /** Muted heading above the section's rows. */
  title?: ReactNode;
  className?: string;
  /** ComboBoxItems, or a React Aria Collection for a dynamic section. */
  children: ReactNode;
}

export function ComboBoxSection<T extends object>({ title, className, children, ...props }: ComboBoxSectionProps<T>) {
  return (
    <AriaListBoxSection {...props} className={cx("flex flex-col gap-1 [&:not(:first-child)]:pt-2", className)}>
      {title ? <AriaHeader className="ps-2 pt-1 pb-0.5 text-body-medium text-text-secondary">{title}</AriaHeader> : null}
      {children}
    </AriaListBoxSection>
  );
}
