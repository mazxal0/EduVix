"use client";
import {useText} from "./language";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";

type Item = { index: number; value: string; label: string; disabled: boolean };
type Props = Omit<ComponentPropsWithoutRef<"select">, "multiple" | "size"> & {
  searchable?: boolean;
};

// Keep the real select for form data, required validation and native touch pickers.
export function Select({ searchable, ...props }: Props) {
 const tr=useText();
  const control = useRef<HTMLSelectElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [active, highlight] = useState(-1);
  const [query, filter] = useState("");
  const open = items.length > 0;
  const hasSearch = searchable ?? items.length > 8;
  const matches = items.filter((o) =>
    o.label
      .toLocaleLowerCase("en")
      .includes(query.trim().toLocaleLowerCase("en")),
  );
  const enabled = matches.filter((o) => !o.disabled);
  const selected = control.current?.selectedIndex;
  const current = enabled.some((o) => o.index === active)
    ? active
    : enabled[0]?.index;
  const target =
    control.current?.closest("dialog") ?? control.current?.ownerDocument.body;
  const label = props["aria-label"] || tr("Select an option");
  function close(focus = false) {
    setItems([]);
    filter("");
    if (focus) control.current?.focus({ preventScroll: true });
  }
  function show() {
    const el = control.current;
    if (!el || el.disabled) return;
    const options = Array.from(el.options, (o, index) => ({
      index,
      value: o.value,
      label: o.label,
      disabled: o.disabled,
    }));
    if (!options.length) return;
    el.focus({ preventScroll: true });
    highlight(el.selectedIndex);
    setItems(options);
  }
  function pick(index: number) {
    const el = control.current;
    if (!el || el.disabled || !items[index] || items[index].disabled) return;
    // The roster might have refreshed while the menu was open.
    const option = Array.from(el.options).find(
      (o) => o.value === items[index].value && o.label === items[index].label,
    );
    if (!option || option.disabled) return close(true);
    index = option.index;
    close(true);
    if (el.selectedIndex !== index) {
      el.selectedIndex = index;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  function keys(e: KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "Tab") {
      if (search.current === document.activeElement) control.current?.focus();
      close();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    if (e.key === "Enter" || (!hasSearch && e.key === " ")) {
      e.preventDefault();
      if (current != null) pick(current);
      return;
    }
    if (hasSearch && ["Home", "End"].includes(e.key)) return;
    const i = enabled.findIndex((o) => o.index === current);
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      if (!enabled.length) return;
      const next =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? enabled.length - 1
            : (i + (e.key === "ArrowDown" ? 1 : -1) + enabled.length) %
              enabled.length;
      highlight(enabled[next].index);
    } else if (!hasSearch && e.key.length === 1) {
      e.preventDefault();
      const first = [...enabled.slice(i + 1), ...enabled.slice(0, i + 1)].find(
        (o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()),
      );
      if (first) highlight(first.index);
    }
  }
  useLayoutEffect(() => {
    if (!open) return;
    const el = control.current!,
      box = menu.current!;
    const place = () => {
      const r = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const top = vv?.offsetTop ?? 0,
        bottom = top + (vv?.height ?? innerHeight);
      const w = Math.min(
        innerWidth - 24,
        Math.max(
          r.width,
          hasSearch ? 260 : 190,
          Math.min(390, Math.max(...items.map((o) => o.label.length)) * 8 + 56),
        ),
      );
      const above = r.top - top - 14,
        below = bottom - r.bottom - 14;
      const flip =
        below < Math.min(310, items.length * 38 + 22) && above > below;
      const h = Math.min(354, Math.max(108, flip ? above : below));
      Object.assign(box.style, {
        width: w + "px",
        maxHeight: h + "px",
        left: Math.max(12, Math.min(r.left, innerWidth - w - 12)) + "px",
      });
      box.style.top =
        (flip
          ? Math.max(top + 6, r.top - box.offsetHeight - 5)
          : Math.min(bottom - box.offsetHeight - 6, r.bottom + 5)) + "px";
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(box);
    search.current?.focus({ preventScroll: true });
    const outside = (e: Event) => {
      const node = e.target as Node;
      if (!box.contains(node) && !el.contains(node)) close();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [open, hasSearch, items]);
  useLayoutEffect(() => {
    if (open && current !== undefined) {
      const el = document.getElementById(id + "-" + current);
      if (el?.parentElement) {
        const box = el.parentElement;
        if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop;
        if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight)
          box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight;
      }
    }
  }, [open, current, id, query]);
  const activeID = open && current != null ? id + "-" + current : undefined;
  return (
    <span className="combo" data-expanded={open}>
      <select
        {...props}
        ref={control}
        aria-expanded={open || undefined}
        aria-controls={open ? id : undefined}
        aria-activedescendant={activeID}
        onKeyDown={keys}
        onMouseDown={(e) => {
          if (
            e.button !== 0 ||
            ((searchable ?? e.currentTarget.options.length > 8) === false &&
              matchMedia("(pointer:coarse)").matches)
          )
            return;
          e.preventDefault();
          if (open) close(true);
          else show();
        }}
      />
      <ChevronDown size={16} aria-hidden />
      {open &&
        target &&
        createPortal(
          <div
            ref={menu}
            className="options-popup"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onKeyDown={keys}
          >
            {hasSearch && (
              <div className="options-search">
                <Search size={16} />
                <input
                  ref={search}
                  role="combobox"
                  aria-expanded="true"
                  aria-controls={id}
                  aria-activedescendant={activeID}
                  aria-label={tr("Search options")}
                  autoComplete="off"
                  placeholder={tr("Search…")}
                  value={query}
                  onChange={(e) => {
                    filter(e.target.value);
                    highlight(-1);
                  }}
                />
              </div>
            )}
            <div
              className="options-scroll"
              role="listbox"
              aria-label={label}
              id={id}
            >
              {matches.map((o) => (
                <div
                  role="option"
                  key={o.index}
                  id={id + "-" + o.index}
                  aria-selected={selected === o.index}
                  aria-disabled={o.disabled}
                  data-active={current === o.index}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(o.index)}
                >
                  <span>{o.label}</span>
                  {selected === o.index && <Check size={16} />}
                </div>
              ))}
              {!matches.length && <p role="status">{tr("No results")}</p>}
            </div>
          </div>,
          target,
        )}
    </span>
  );
}
