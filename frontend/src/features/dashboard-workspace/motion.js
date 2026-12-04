import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

const reducedMotion = "(prefers-reduced-motion: reduce)";
const parallaxPointer = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

function subscribe(callback) {
  const query = window.matchMedia(reducedMotion);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function animationsAllowed() {
  return !window.matchMedia(reducedMotion).matches;
}

export function useDashboardAnimations() {
  return useSyncExternalStore(subscribe, animationsAllowed, () => false);
}

export function useWorkspaceTransition(route) {
  const ref = useRef(null);
  const animate = useDashboardAnimations();
  useLayoutEffect(() => {
    if (!animate) return undefined;
    const animation = ref.current?.animate?.(
      [{ opacity: 0.78 }, { opacity: 1 }],
      { duration: 180, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
    );
    return () => animation?.cancel();
  }, [route, animate]);
  return ref;
}

function moveCard(event) {
  if (event.pointerType !== "mouse" || !window.matchMedia(parallaxPointer).matches) return;
  const card = event.currentTarget;
  const bounds = card.getBoundingClientRect();
  const x = Math.max(-0.5, Math.min(0.5, (event.clientX - bounds.left) / bounds.width - 0.5));
  const y = Math.max(-0.5, Math.min(0.5, (event.clientY - bounds.top) / bounds.height - 0.5));
  card.style.setProperty("--tilt-x", `${-y * 8}deg`);
  card.style.setProperty("--tilt-y", `${x * 8}deg`);
  card.style.setProperty("--light-x", `${50 + x * 100}%`);
  card.style.setProperty("--light-y", `${50 + y * 100}%`);
}

function resetCard(event) {
  const { style } = event.currentTarget;
  for (const property of ["--tilt-x", "--tilt-y", "--light-x", "--light-y"]) style.removeProperty(property);
}

export const dashboardTilt = { onPointerMove: moveCard, onPointerLeave: resetCard, onPointerCancel: resetCard };
