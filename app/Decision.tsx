"use client";
import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Trash2,
  FileWarning,
  Send,
  LogOut,
  ArchiveRestore,
  X,
} from "lucide-react";
import { usePreferences } from "./Preferences";
import "./decision.css";

const symbols = {
  remove: Trash2,
  leave: LogOut,
  publish: Send,
  unpublish: ArchiveRestore,
  notice: FileWarning,
};
type Options = {
  kind: keyof typeof symbols;
  title: string;
  description: string;
  action: string;
  preview?: string;
  confirmText?: string;
};
type Resolve = (ok: boolean) => void;

// Present one decision at a time. Navigating away always cancels a pending action.
export function useDecision() {
  const [choice, set] = useState<Options | null>(null);
  const pending = useRef<Resolve | null>(null);
  const ask = useCallback(
    (opts: Options) =>
      new Promise<boolean>((resolve) => {
        if (pending.current) {
          resolve(false);
          return;
        }
        pending.current = resolve;
        set(opts);
      }),
    [],
  );
  const finish = useCallback((ok: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    set(null);
    resolve?.(ok);
  }, []);
  useLayoutEffect(
    () => () => {
      pending.current?.(false);
      pending.current = null;
    },
    [],
  );
  return {
    ask,
    pending,
    modal: choice
      ? createPortal(
          <Decision choice={choice} finish={finish} />,
          document.body,
        )
      : null,
  };
}
function Decision({ choice, finish }: { choice: Options; finish: Resolve }) {
  const { t } = usePreferences(false);
  const id = useId(),
    box = useRef<HTMLDialogElement>(null),
    safe = useRef<HTMLButtonElement>(null);
  const Icon = symbols[choice.kind];
  const notice = choice.kind === "notice";
  const [typed,setTyped]=useState("");
  const confirmed=!choice.confirmText || typed===choice.confirmText;
  useLayoutEffect(() => {
    const el = box.current!;
    el.showModal();
    safe.current?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  function choose(ok: boolean) {
    if (ok && !confirmed) return;
    box.current?.close();
    finish(ok);
  }
  return (
    <dialog
      ref={box}
      className="decision"
      data-kind={choice.kind}
      aria-labelledby={id}
      aria-describedby={id + "-text"}
      onCancel={(e) => {
        e.preventDefault();
        choose(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.stopPropagation();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) choose(false);
      }}
    >
      <div className="decision-content">
        <div className="decision-top">
          <span>
            <Icon aria-hidden="true" />
          </span>
          <button
            type="button"
            className="decision-close"
            aria-label={t("إغلاق", "Close")}
            onClick={() => choose(false)}
          >
            <X />
          </button>
        </div>
        <h2 id={id}>{choice.title}</h2>
        <p id={id + "-text"}>{choice.description}</p>
        {choice.preview && (
          <div className="decision-preview">
            <span dir="auto">{choice.preview.slice(0, 200)}</span>
          </div>
        )}
        {choice.confirmText && <label className="decision-confirm">
          <span>{t("اكتب اسم المستخدم كاملًا للتأكيد:", "Type the full username to confirm:")} <bdi>{choice.confirmText}</bdi></span>
          <input type="text" dir="ltr" value={typed} autoComplete="off" autoCapitalize="none" spellCheck={false}
            onChange={e=>setTyped(e.target.value)} />
        </label>}
        <div className="decision-buttons">
          {!notice && (
            <button type="button" ref={safe} onClick={() => choose(false)}>
              {t("إلغاء", "Cancel")}
            </button>
          )}
          <button
            type="button"
            ref={notice ? safe : undefined}
            className="decision-submit"
            disabled={!confirmed}
            onClick={() => choose(true)}
          >
            {choice.action}
          </button>
        </div>
      </div>
    </dialog>
  );
}
