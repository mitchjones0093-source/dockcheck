import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  consumeAuthCode,
  createWorkspace,
  getWorkspaceByEmail,
  getWorkspaceById,
  saveAuthCode,
  updateWorkspaceSettings,
} from "../db/repositories";
import type { WorkspaceRecord } from "../types";

export const WORKSPACE_COOKIE_NAME = "dc_ws";
const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 180; // 180 days

function getSecret(): string {
  return (
    process.env.SESSION_SECRET || "dockcheck-dev-session-secret-change-me"
  );
}

export function signWorkspaceId(workspaceId: string): string {
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(workspaceId)
    .digest("base64url");
  return `${workspaceId}.${sig}`;
}

export function verifySignedWorkspaceCookie(
  rawCookie: string | undefined
): string | null {
  if (!rawCookie) return null;
  const parts = rawCookie.split(".");
  if (parts.length !== 2) return null;
  const [workspaceId, sig] = parts;
  if (!workspaceId || !sig) return null;

  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(workspaceId)
    .digest("base64url");

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return null;
    return crypto.timingSafeEqual(a, b) ? workspaceId : null;
  } catch {
    return null;
  }
}

export function attachWorkspaceCookie(
  res: NextResponse,
  workspaceId: string
): NextResponse {
  res.cookies.set(WORKSPACE_COOKIE_NAME, signWorkspaceId(workspaceId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE_SEC,
  });
  return res;
}

/**
 * Resolves the current workspace from the signed httpOnly cookie.
 * If no cookie exists or the workspace was deleted, creates a fresh isolated
 * anonymous workspace so visitors never hit a login wall before their "Aha" audit.
 */
export async function resolveOrCreateWorkspace(): Promise<{
  workspace: WorkspaceRecord;
  isNew: boolean;
}> {
  const store = await cookies();
  const raw = store.get(WORKSPACE_COOKIE_NAME)?.value;
  const verifiedId = verifySignedWorkspaceCookie(raw);

  if (verifiedId) {
    const existing = await getWorkspaceById(verifiedId);
    if (existing) {
      return { workspace: existing, isNew: false };
    }
  }

  const created = await createWorkspace();
  return { workspace: created, isNew: true };
}

export function hashLoginCode(email: string, code: string): string {
  return crypto
    .createHash("sha256")
    .update(`${email.trim().toLowerCase()}:${code.trim()}:${getSecret()}`)
    .digest("hex");
}

export async function issueEmailVerificationCode(
  currentWorkspaceId: string,
  email: string
): Promise<{ code: string; expiresAt: string; targetWorkspaceId: string }> {
  const normalized = email.trim().toLowerCase();
  const existingByEmail = await getWorkspaceByEmail(normalized);
  const targetWorkspaceId = existingByEmail?.id || currentWorkspaceId;

  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  await saveAuthCode({
    workspaceId: targetWorkspaceId,
    email: normalized,
    codeHash: hashLoginCode(normalized, code),
    expiresAt,
  });

  return { code, expiresAt, targetWorkspaceId };
}

export async function verifyEmailClaimCode(
  currentWorkspaceId: string,
  email: string,
  code: string
): Promise<WorkspaceRecord | null> {
  const normalized = email.trim().toLowerCase();
  const consumed = await consumeAuthCode(
    normalized,
    hashLoginCode(normalized, code)
  );
  if (!consumed) return null;

  const existingByEmail = await getWorkspaceByEmail(normalized);
  if (existingByEmail) {
    return existingByEmail;
  }

  // Claim the current anonymous workspace with this email
  const targetId = consumed.workspaceId || currentWorkspaceId;
  const updated = await updateWorkspaceSettings(targetId, {
    email: normalized,
    alertEmail: normalized,
  });
  return updated;
}

export function verifyFounderPassphrase(candidate: string | null): boolean {
  const configured =
    process.env.FOUNDER_PASSPHRASE || "dockcheck-founder";
  if (!candidate) return false;
  try {
    const a = Buffer.from(candidate);
    const b = Buffer.from(configured);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
