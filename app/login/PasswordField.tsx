"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import styles from "./login.module.css";

export function PasswordField({
  id,
  name,
  label,
  register,
  optional = false,
  placeholder,
  en,
}: {
  id: string;
  name?: string;
  label: string;
  register: boolean;
  optional?: boolean;
  placeholder?: string;
  en: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={styles.field}>
      <div className={styles.row}>
        <label htmlFor={id}>{label}</label>
      </div>
      <div className={styles.secret}>
        <input
          id={id}
          name={name}
          required={!optional}
          type={visible ? "text" : "password"}
          minLength={register && !optional ? 15 : undefined}
          maxLength={128}
          autoComplete={register ? "new-password" : "current-password"}
          placeholder={placeholder}
        />
        <button
          type="button"
          className={styles.reveal}
          aria-label={
            en
              ? visible
                ? "Hide password"
                : "Show password"
              : visible
                ? "إخفاء كلمة المرور"
                : "إظهار كلمة المرور"
          }
          aria-controls={id}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </div>
  );
}

