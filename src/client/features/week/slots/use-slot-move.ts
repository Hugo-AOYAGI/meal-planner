import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { MoveSlotInput } from "@shared/schemas";

type SlotRef = MoveSlotInput["to"];

/** Marks the cards a meal can be dropped on, as "date|moment". */
export const DROP_ATTRIBUTE = "data-plan-slot";
/** Set on the card under the finger while a meal is carried. */
const OVER_ATTRIBUTE = "data-drop-over";

/** How long a card is held before it lifts, and how far the finger may move meanwhile (more is a scroll). */
const HOLD_MS = 600;
const SLOP_PX = 10;
/** Near these edges of the scrolling area, the planning scrolls under the carried meal. */
const EDGE_PX = 90;

export const dropKey = ({ date, moment }: SlotRef) => `${date}|${moment}`;
const parseKey = (key: string): SlotRef => {
  const [date, moment] = key.split("|");
  return { date: date!, moment: moment as SlotRef["moment"] };
};

// whether a meal is being carried, anywhere: the planning then opens every lunch and dinner to drop it on
let anyCarried = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
/** True while a meal is carried: every day shows both its lunch and its dinner. */
export const useCarrying = () => useSyncExternalStore(subscribe, () => anyCarried);

/**
 * Opens or closes the planning's extra slots, keeping the day `date` where it is on screen: the rows that appear or
 * go above it would otherwise push it away from the finger.
 */
function revealSlots(carried: boolean, date: string, scroller: Element | null) {
  const anchor = document.querySelector(`[data-date="${date}"]`);
  const before = anchor?.getBoundingClientRect().top;
  flushSync(() => {
    anyCarried = carried;
    listeners.forEach((listener) => listener());
  });
  const after = anchor?.getBoundingClientRect().top;
  if (scroller && before !== undefined && after !== undefined) scroller.scrollBy(0, after - before);
}

/**
 * Long press on a card, then drag: a copy of the card follows the finger, and letting go over another card
 * (`DROP_ATTRIBUTE`) calls `onDrop` with it. Releasing elsewhere, or without moving, puts it back.
 * Returns the props of the card's outer element and whether it is being carried.
 */
export function useSlotMove(from: SlotRef, enabled: boolean, onDrop: (to: SlotRef) => void) {
  const [carrying, setCarrying] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    const card = event.currentTarget;
    // events from the card's editor bubble here through its portal: only the card itself is held
    if (!enabled || event.button !== 0 || stop.current || !card.contains(event.target as Node)) return;
    const start = { x: event.clientX, y: event.clientY };
    const point = { ...start };
    const scroller = card.closest("main");
    let ghost: HTMLElement | null = null;
    let over: HTMLElement | null = null;
    let frame = 0;
    let droppedOn: SlotRef | null = null;

    const targetAt = () => {
      const el = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>(`[${DROP_ATTRIBUTE}]`) ?? null;
      return el === card ? null : el;
    };
    const hover = () => {
      const next = targetAt();
      if (next === over) return;
      over?.removeAttribute(OVER_ATTRIBUTE);
      next?.setAttribute(OVER_ATTRIBUTE, "");
      over = next;
    };
    const follow = () => {
      if (ghost) ghost.style.transform = `translate(${point.x - start.x}px, ${point.y - start.y}px) scale(1.03)`;
    };
    const autoScroll = () => {
      if (scroller) {
        const { top, bottom } = scroller.getBoundingClientRect();
        const speed = point.y < top + EDGE_PX ? -(top + EDGE_PX - point.y) : point.y > bottom - EDGE_PX ? point.y - (bottom - EDGE_PX) : 0;
        if (speed) {
          scroller.scrollBy(0, speed / 4);
          hover();
        }
      }
      frame = requestAnimationFrame(autoScroll);
    };

    const lift = () => {
      const rect = card.getBoundingClientRect();
      ghost = card.cloneNode(true) as HTMLElement;
      ghost.removeAttribute(DROP_ATTRIBUTE);
      ghost.setAttribute("aria-hidden", "true");
      // the copy leaves the day block that colours it: it brings the colour along
      const day = getComputedStyle(card).getPropertyValue("--day");
      ghost.style.setProperty("--day", day);
      Object.assign(ghost.style, {
        position: "fixed",
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        margin: "0",
        zIndex: "100",
        pointerEvents: "none",
        background: day || "var(--background)",
        borderRadius: "0.5rem",
        boxShadow: "0 12px 32px rgb(0 0 0 / 0.22)",
        opacity: "0.95",
        transition: "transform 60ms linear",
      });
      document.body.append(ghost);
      follow();
      navigator.vibrate?.(15);
      setCarrying(true);
      revealSlots(true, from.date, scroller);
      frame = requestAnimationFrame(autoScroll);
    };
    const timer = window.setTimeout(lift, HOLD_MS);

    const onMove = (e: PointerEvent) => {
      point.x = e.clientX;
      point.y = e.clientY;
      if (!ghost) {
        if (Math.hypot(point.x - start.x, point.y - start.y) > SLOP_PX) end();
        return;
      }
      follow();
      hover();
    };
    // once lifted, the finger carries the meal instead of scrolling the page
    const holdScroll = (e: TouchEvent) => ghost && e.cancelable && e.preventDefault();
    // the release must not also open the card it started on, or the one it lands on
    const swallowClick = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
    };
    const onUp = () => {
      const target = ghost && over;
      const lifted = Boolean(ghost);
      const to = target ? parseKey(target.getAttribute(DROP_ATTRIBUTE)!) : null;
      if (to) onDrop(to);
      droppedOn = to;
      end();
      if (lifted) {
        window.addEventListener("click", swallowClick, { capture: true, once: true });
        window.setTimeout(() => window.removeEventListener("click", swallowClick, { capture: true }), 400);
      }
    };

    function end() {
      const lifted = Boolean(ghost);
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      ghost?.remove();
      over?.removeAttribute(OVER_ATTRIBUTE);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", end);
      document.removeEventListener("touchmove", holdScroll);
      stop.current = null;
      setCarrying(false);
      // after a drop, the extra slots close once the planning shows the meal in its new place, not before
      // (the day it landed on, or its own, stays in place on screen)
      const close = () => revealSlots(false, droppedOn?.date ?? from.date, scroller);
      if (lifted) window.setTimeout(close, droppedOn ? 80 : 0);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", end);
    document.addEventListener("touchmove", holdScroll, { passive: false });
    stop.current = end;
  }

  return {
    carrying,
    props: {
      [DROP_ATTRIBUTE]: dropKey(from),
      onPointerDown,
      // a long press would otherwise open the browser's menu (and select text) on phones
      onContextMenu: (e: ReactMouseEvent<HTMLElement>) => enabled && e.currentTarget.contains(e.target as Node) && e.preventDefault(),
    },
  };
}
