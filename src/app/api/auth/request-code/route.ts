import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  attachWorkspaceCookie,
  issueEmailVerificationCode,
  resolveOrCreateWorkspace,
} from "@/lib/auth/workspace";
import { sendEmailMessage } from "@/lib/alerts/dispatcher";

const schema = z.object({
  email: z.string().email(),
});

export async function POST(req: NextRequest) {
  try {
    const { workspace, isNew } = await resolveOrCreateWorkspace();
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid work email address." },
        { status: 400 }
      );
    }

    const { code } = await issueEmailVerificationCode(
      workspace.id,
      parsed.data.email
    );

    const emailRes = await sendEmailMessage({
      to: parsed.data.email,
      subject: `Your DockCheck login code: ${code}`,
      text: `Enter this 6-digit code in DockCheck to claim or sign in to your workspace:\n\n${code}\n\nThis code expires in 15 minutes.`,
    });

    const isDevConsole = emailRes.provider === "dev_console";

    const res = NextResponse.json({
      ok: true,
      delivered: emailRes.delivered,
      provider: emailRes.provider,
      // Show dev code preview only when SMTP/Resend isn't configured in local dev
      devCodePreview: isDevConsole ? code : undefined,
      message: isDevConsole
        ? "Email SMTP/Resend not configured locally — use the 6-digit dev code shown below."
        : `We sent a 6-digit verification code to ${parsed.data.email}.`,
    });

    if (isNew) attachWorkspaceCookie(res, workspace.id);
    return res;
  } catch (err) {
    console.error("[POST /api/auth/request-code]", err);
    return NextResponse.json(
      { error: "Failed to issue verification code" },
      { status: 500 }
    );
  }
}
