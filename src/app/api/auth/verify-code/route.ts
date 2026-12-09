import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  attachWorkspaceCookie,
  resolveOrCreateWorkspace,
  verifyEmailClaimCode,
} from "@/lib/auth/workspace";
import { isWorkspacePaid } from "@/lib/db/repositories";

const schema = z.object({
  email: z.string().email(),
  code: z.string().min(6).max(6),
});

export async function POST(req: NextRequest) {
  try {
    const { workspace } = await resolveOrCreateWorkspace();
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter your email and 6-digit verification code." },
        { status: 400 }
      );
    }

    const verifiedWorkspace = await verifyEmailClaimCode(
      workspace.id,
      parsed.data.email,
      parsed.data.code
    );

    if (!verifiedWorkspace) {
      return NextResponse.json(
        { error: "Invalid or expired 6-digit code. Request a new code." },
        { status: 401 }
      );
    }

    const res = NextResponse.json({
      ok: true,
      workspace: verifiedWorkspace,
      isPaid: isWorkspacePaid(verifiedWorkspace),
    });
    attachWorkspaceCookie(res, verifiedWorkspace.id);
    return res;
  } catch (err) {
    console.error("[POST /api/auth/verify-code]", err);
    return NextResponse.json(
      { error: "Verification failed" },
      { status: 500 }
    );
  }
}
