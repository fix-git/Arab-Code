"use client";
import { useParams } from "next/navigation";
import { StatusPage } from "../StatusPage";

export default function MissingPage() {
  return <StatusPage lang={useParams()?.lang === "en" ? "en" : "ar"} status={404}/>;
}
