import { useSyncExternalStore } from "react";
import { getState, replaceState, setChangeHandler } from "./store";
import { merge } from "./merge";
import { getPasscode } from "./importApi";

export type SyncStatus = "off" | "idle" | "syncing" | "synced" | "offline" | "passcode" | "error";
let status: SyncStatus = "idle";
let detail = "";
const subs = new Set<() => void>();
const setStatus = (s: SyncStatus, d = "") => { status = s; detail = d; subs.forEach((f) => f()); };
export const useSyncStatus = () => ({
  status: useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => status),
  detail,
});

let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;
let dirty = false;

export async function syncNow() {
  if (running) { dirty = true; return; }
  if (status === "off") return;
  running = true; dirty = false;
  setStatus("syncing");
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-passcode": getPasscode() },
      body: JSON.stringify(getState()),
    });
    if (res.status === 404 || res.status === 501) { setStatus("off", "Cloud sync isn't set up on this server yet."); return; }
    if (res.status === 401) { setStatus("passcode"); return; }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { setStatus("error", body.error || `Server error ${res.status}`); return; }
    replaceState(merge(getState(), body));
    setStatus("synced");
  } catch {
    setStatus("offline");
  } finally {
    running = false;
    if (dirty) schedule(500);
  }
}

function schedule(ms = 1500) {
  if (status === "off") return;
  clearTimeout(timer);
  timer = setTimeout(syncNow, ms);
}

export function startSync() {
  setChangeHandler(() => { dirty = true; schedule(); });
  syncNow();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") syncNow(); });
  window.addEventListener("online", () => syncNow());
}
export const retrySync = () => { if (status === "off") status = "idle"; syncNow(); };
