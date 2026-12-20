"use client";
import { withStatus } from "../../lib/error-status";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Laptop, LockKeyhole, LogOut, RefreshCw } from "lucide-react";
import { useText } from "./Components";
import "./security-settings.css";

type Device = { id: string; current: boolean; createdAt: number; expiresAt: number; device: string };
const endpoint = "/api/settings/security";
const moment = (seconds: number, en: boolean) =>
  new Intl.DateTimeFormat(en ? "en" : "ar", { dateStyle: "medium", timeStyle: "short" })
    .format(new Date(seconds * 1000));

export default function AccountSecuritySettings({ provider }: { provider: string }) {
  const { t, en } = useText();
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>();
  const [refreshing, setRefreshing] = useState(false);
  const [operation, setOperation] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [deviceStatus, setDeviceStatus] = useState("");
  const [passwordStatus, setPasswordStatus] = useState("");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const busy = !!operation;

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setRefreshing(true);
    setLoadError(undefined);
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal });
      if (!response.ok) throw response.status;
      const data = await response.json() as { sessions: Device[] };
      if (!Array.isArray(data.sessions)) throw new Error();
      if (!signal?.aborted) setDevices(data.sessions);
    } catch (error) {
      if (!signal?.aborted) setLoadError(error);
    } finally {
      if (!signal?.aborted) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  async function mutate(body: Record<string, unknown>) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { response, data: await response.json() as { error?: string } };
  }

  async function revoke(action: string) {
    setOperation(action);
    setDeviceStatus("");
    try {
      const { response } = await mutate(action === "others"
        ? { action: "revokeOthers" }
        : { action: "revoke", id: action });
      if (!response.ok) throw response.status;
      setConfirmation("");
      setDeviceStatus(action === "others"
        ? t("تم تسجيل الخروج من الأجهزة التانية.", "Signed out of your other devices.")
        : t("تم تسجيل الخروج من الجلسة.", "Signed out of this session."));
      await refresh();
    } catch (code) {
      setDeviceStatus(withStatus(code,t("ما قدرناش ننهي الجلسة. حدّث القائمة وجرّب تاني.", "Couldn't end the session. Refresh the list and try again.")));
    } finally {
      setOperation("");
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const newPassword = String(fields.get("newPassword") ?? "");
    setPasswordStatus("");
    if (newPassword !== String(fields.get("confirmation") ?? "")) {
      setPasswordStatus(t("كلمتا السر مش متطابقتين.", "The passwords don't match."));
      return;
    }
    setOperation("password");
    try {
      const { response, data } = await mutate({
        action: "password", newPassword,
        currentPassword: String(fields.get("currentPassword") ?? ""),
      });
      if (!response.ok) {
        setPasswordStatus(withStatus(response.status,data.error === "credentials"
          ? t("كلمة السر الحالية غير صحيحة.", "The current password is incorrect.")
          : data.error === "password_policy"
            ? t("اختار كلمة سر مختلفة عن الحالية، ١٥ حرفًا على الأقل.", "Choose a different password with at least 15 characters.")
            : data.error === "limit"
              ? t("محاولات كثيرة. جرّب تاني بعد شوية.", "Too many attempts. Try again later.")
              : t("تعذّر تغيير كلمة السر. جرّب تاني.", "Couldn't change the password. Try again.")));
        return;
      }
      form.reset();
      setPasswordOpen(false);
      setPasswordStatus(t("اتغيّرت كلمة السر واتقفلت الجلسات التانية.", "Password changed and your other sessions were signed out."));
      await refresh();
    } catch {
      setPasswordStatus(t("تعذّر تغيير كلمة السر. جرّب تاني.", "Couldn't change the password. Try again."));
    } finally {
      setOperation("");
    }
  }

  return (
    <div className="ac-security-settings">
      <div className="ac-security-row">
        <span className="ac-security-icon"><LockKeyhole size={18} aria-hidden="true" /></span>
        <div>
          <h3>{t("كلمة السر", "Password")}</h3>
          <p>{provider === "email"
            ? t("تغيير كلمة السر بيسجّل خروجك من أي جهاز تاني.", "Changing your password signs out your other devices.")
            : t("كلمة السر بتتدار من مزوّد تسجيل الدخول.", "Your sign-in provider manages your password.")}</p>
        </div>
        {provider === "email" && <button type="button" className="ac-soft"
          aria-expanded={passwordOpen} aria-controls="security-password-form" disabled={busy}
          onClick={() => { setPasswordOpen(!passwordOpen); setPasswordStatus(""); }}>
          {passwordOpen ? t("إلغاء", "Cancel") : t("تغيير", "Change")}
        </button>}
      </div>
      {passwordOpen && (
        <form id="security-password-form" className="ac-security-form" onSubmit={changePassword}>
          <label>{t("كلمة السر الحالية", "Current password")}
            <input type="password" name="currentPassword" autoComplete="current-password" dir="ltr" required maxLength={128} />
          </label>
          <label>{t("كلمة السر الجديدة", "New password")}
            <input type="password" name="newPassword" autoComplete="new-password" dir="ltr" required minLength={15} maxLength={128} />
          </label>
          <label>{t("تأكيد كلمة السر الجديدة", "Confirm new password")}
            <input type="password" name="confirmation" autoComplete="new-password" dir="ltr" required minLength={15} maxLength={128} />
          </label>
          <button type="submit" className="ac-btn" disabled={busy}>
            {operation === "password" ? t("جاري الحفظ…", "Saving…") : t("احفظ كلمة السر", "Save password")}
          </button>
        </form>
      )}
      {passwordStatus && <p role="status" className="ac-security-message">{passwordStatus}</p>}

      <div className="ac-security-row ac-security-session-heading">
        <span className="ac-security-icon"><Laptop size={18} aria-hidden="true" /></span>
        <div>
          <h3>{t("الأجهزة المسجّلة", "Signed-in devices")}</h3>
          <p>{t("شوف الجلسات المفتوحة وأقفل أي جلسة مش بتستخدمها.", "Review and end any session you no longer use.")}</p>
        </div>
        <button type="button" className="ac-soft" title={t("تحديث القائمة", "Refresh list")}
          aria-label={t("تحديث قائمة الأجهزة", "Refresh devices")} disabled={busy || refreshing}
          onClick={() => void refresh()}>
          <RefreshCw size={17} aria-hidden="true" />
        </button>
      </div>
      {refreshing && !devices && <p className="ac-security-message" role="status">{t("جاري تحميل الأجهزة…", "Loading devices…")}</p>}
      {!!loadError && <p className="ac-security-message" role="status">{withStatus(loadError,t("تعذّر تحميل قائمة الأجهزة.", "Couldn't load your devices."))}</p>}
      {devices && (
        <ul className="ac-security-devices" aria-label={t("الجلسات النشطة", "Active sessions")}>
          {devices.map((device) => (
            <li key={device.id}>
              <div className="ac-security-device">
                <div>
                  <bdi>{device.device || t("جهاز غير معروف", "Unknown device")}</bdi>
                  {device.current && <span className="ac-security-current">{t("الجهاز الحالي", "This device")}</span>}
                  <small>{t("تسجيل الدخول:", "Signed in:")} {moment(device.createdAt, en)}</small>
                </div>
                {!device.current && (
                  <button type="button" className="ac-soft" disabled={busy}
                    onClick={() => setConfirmation(device.id)}
                    aria-expanded={confirmation === device.id}
                    aria-label={t("تسجيل الخروج من الجهاز", "Sign out device")}>
                    <LogOut size={16} aria-hidden="true" />
                    {t("خروج", "Sign out")}
                  </button>
                )}
              </div>
              {confirmation === device.id && <div className="ac-security-confirm">
                <span>{t("تأكيد تسجيل الخروج من الجهاز ده؟", "Sign out this device?")}</span>
                <button type="button" className="ac-btn" disabled={busy} onClick={() => void revoke(device.id)}>{t("تأكيد", "Confirm")}</button>
                <button type="button" className="ac-soft" disabled={busy} onClick={() => setConfirmation("")}>{t("إلغاء", "Cancel")}</button>
              </div>}
            </li>
          ))}
        </ul>
      )}
      {devices?.some((d) => !d.current) && (
        confirmation === "others" ? <div className="ac-security-confirm">
          <span>{t("هتفضل مسجّل دخول على الجهاز ده بس.", "You'll stay signed in on this device only.")}</span>
          <button type="button" className="ac-btn" disabled={busy} onClick={() => void revoke("others")}>{t("تأكيد الخروج", "Confirm sign out")}</button>
          <button type="button" className="ac-soft" disabled={busy} onClick={() => setConfirmation("")}>{t("إلغاء", "Cancel")}</button>
        </div> : <div className="ac-security-other"><button type="button" className="ac-soft"
          disabled={busy} onClick={() => setConfirmation("others")}>{t("تسجيل الخروج من كل الأجهزة التانية", "Sign out all other devices")}</button></div>
      )}
      {deviceStatus && <p role="status" className="ac-security-message">{deviceStatus}</p>}
    </div>
  );
}
