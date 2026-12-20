"use client";
import { useParams } from "next/navigation";
import { failureStatus } from "../../lib/error-status";
import { StatusPage } from "../StatusPage";

export default function ErrorBoundary({ error, reset }: { error: Error; reset: () => void }) {
  const lang = useParams()?.lang === "en" ? "en" : "ar";
  return <StatusPage lang={lang} status={failureStatus(error)} reset={reset}/>;
}
