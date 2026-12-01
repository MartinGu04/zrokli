"use client";

import { useSyncExternalStore } from "react";
import { emptyStore, loadStore, saveStore, type Store } from "@/lib/storage";

/** Tiny client-side store around localStorage with React subscription. */
let current: Store | null = null;
const listeners = new Set<() => void>();
const SERVER_SNAPSHOT = emptyStore();

function ensure(): Store {
  if (!current) current = typeof window === "undefined" ? SERVER_SNAPSHOT : loadStore();
  return current;
}

export function getStore(): Store {
  return ensure();
}

export function setStore(updater: (s: Store) => Store): Store {
  current = updater(ensure());
  saveStore(current);
  listeners.forEach((l) => l());
  return current;
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key && e.key.startsWith("zrokli:")) {
      current = loadStore();
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useStore(): Store {
  return useSyncExternalStore(subscribe, ensure, () => SERVER_SNAPSHOT);
}

/** True after hydration; use to avoid SSR/localStorage mismatches. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
