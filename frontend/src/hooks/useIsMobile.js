import { useCallback, useSyncExternalStore } from "react";

// Mirrors the CSS breakpoints in index.css.
function useMediaQuery(query) {
  const subscribe = useCallback((onStoreChange) => {
    if (typeof window === "undefined" || !window.matchMedia) {
      return () => {};
    }

    const mediaQuery = window.matchMedia(query);
    mediaQuery.addEventListener
      ? mediaQuery.addEventListener("change", onStoreChange)
      : mediaQuery.addListener(onStoreChange);

    return () => {
      mediaQuery.removeEventListener
        ? mediaQuery.removeEventListener("change", onStoreChange)
        : mediaQuery.removeListener(onStoreChange);
    };
  }, [query]);

  const getSnapshot = useCallback(() => {
    return typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia(query).matches
      : false;
  }, [query]);

  const getServerSnapshot = useCallback(() => false, []);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useIsMobile() {
  return useMediaQuery("(max-width: 768px)");
}

export function useIsSmallPhone() {
  return useMediaQuery("(max-width: 480px)");
}
