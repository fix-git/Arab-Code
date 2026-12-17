import type { Metadata } from "next";
import LoginForm from "./LoginForm";

export const metadata: Metadata = {
  title: "تسجيل الدخول | Arab code",
  description: "تسجيل الدخول أو إنشاء حساب في مجتمع Arab code.",
};
export default function LoginPage() {
  return <LoginForm />;
}
