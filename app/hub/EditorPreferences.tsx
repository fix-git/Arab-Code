"use client";

import { useSyncExternalStore } from "react";

export type EditorPreferences = {
  fontSize: 12 | 14 | 16 | 18;
  wrapLines: boolean;
  defaultWorkTab: "preview" | "code";
  draftsFirst: boolean;
};

export const defaultEditorPreferences: EditorPreferences = {
  fontSize: 14,
  wrapLines: false,
  defaultWorkTab: "preview",
  draftsFirst: true,
};

const editorKey = "arab-editor-settings";
const editorEvent = "arab-editor-settings-change";
let inMemory = "";

function clean(value: unknown): EditorPreferences {
  const p = value && typeof value === "object" ? value as Partial<EditorPreferences> : {};
  return {
    fontSize: p.fontSize === 12 || p.fontSize === 16 || p.fontSize === 18 ? p.fontSize : 14,
    wrapLines: p.wrapLines === true,
    defaultWorkTab: p.defaultWorkTab === "code" ? "code" : "preview",
    draftsFirst: p.draftsFirst !== false,
  };
}

function readFromDevice() {
  try {
    return localStorage.getItem(editorKey) ?? inMemory;
  } catch {
    return inMemory;
  }
}

function decode(raw: string) {
  try { return clean(JSON.parse(raw)); }
  catch { return defaultEditorPreferences; }
}

function subscribe(callback: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === editorKey || event.key === null) {
      inMemory = "";
      callback();
    }
  };
  window.addEventListener(editorEvent, callback);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(editorEvent, callback);
    window.removeEventListener("storage", storage);
  };
}

function setPreference<K extends keyof EditorPreferences>(key: K, value: EditorPreferences[K]) {
  const next = JSON.stringify(clean({ ...decode(readFromDevice()), [key]: value }));
  inMemory = next;
  try { localStorage.setItem(editorKey, next); } catch {}
  window.dispatchEvent(new Event(editorEvent));
}

export function useEditorPreferences() {
  const saved = useSyncExternalStore(subscribe, readFromDevice, () => "");
  return { ...decode(saved), setPreference };
}
