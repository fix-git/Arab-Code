import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { digest, open, seal } from "./crypto";
import { flags, sessionName } from "./session";

const pending = "__Host-arab-vx-pending";
const trusted = "__Host-arab-vx-link";
type Proof = { subject: string; mailbox: string; expires: number };

function read<T extends Proof>(req: NextRequest, key: string) {
  const value = req.cookies.get(key)?.value;
  if (!value) return;
  try {
    const proof = open<T>(key, value);
    if (proof.expires > Date.now()) return proof;
  } catch { /* Invalid cookies never authorize access. */ }
}

export function offerLink(response: NextResponse, subject: string, mailbox: string) {
  const proof = { subject, mailbox, expires: Date.now() + 600_000 };
  response.cookies.set(pending, seal(pending, proof), { ...flags, maxAge: 600 });
  return response;
}

export function pendingDigest(req: NextRequest) {
  const value = req.cookies.get(pending)?.value;
  return value ? digest(value) : undefined;
}

// Only called after successful authentication by the original provider.
export function rememberLink(req: NextRequest, response: NextResponse, consent: string | undefined,
  id: string, mailbox: string) {
  const proof = read<Proof>(req, pending);
  if (!response.cookies.get(sessionName)?.value) return response;
  if (req.cookies.has(pending)) response.cookies.set(pending, "", { ...flags, maxAge: 0 });
  if (consent && consent === pendingDigest(req) && proof && proof.mailbox === mailbox) {
    const maxAge = 30 * 86400;
    const link = { ...proof, id, expires: Date.now() + maxAge * 1000 };
    response.cookies.set(trusted, seal(trusted, link), { ...flags, maxAge });
  }
  return response;
}

// This cookie alone is never a credential. Require a fresh VanitasX exchange.
export function linkedAccount(req: NextRequest, subject: string, mailbox: string) {
  const link = read<Proof & { id: string }>(req, trusted);
  if (link && link.subject === subject && link.mailbox === mailbox) return link.id;
}
