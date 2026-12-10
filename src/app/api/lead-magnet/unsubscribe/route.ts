import { NextRequest, NextResponse } from "next/server";
import { markLeadUnsubscribed } from "@/lib/db/repositories";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!token) {
    return new NextResponse("Invalid unsubscribe link.", { status: 400 });
  }

  const updated = await markLeadUnsubscribed(token);
  const title = updated ? "You're unsubscribed" : "Link not found";
  const body = updated
    ? `We've removed <strong>${updated.email.replace(/[<>&"]/g, "")}</strong> from all DockCheck follow-up emails. Your CFO Leakage Report and Excel Kit links still remain accessible anytime.`
    : "This unsubscribe link is invalid or has already expired.";

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex,nofollow" />
  <title>${title} — DockCheck</title>
  <style>
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:#080a0f; color:#f4f6fb; display:flex; min-height:100vh; align-items:center; justify-content:center; padding:24px; }
    .card { max-width:460px; background:#0f131c; border:1px solid #1f2638; border-radius:16px; padding:28px; }
    h1 { margin:0 0 10px; font-size:20px; }
    p { margin:0 0 20px; color:#9ba5bc; font-size:14px; line-height:1.6; }
    a { display:inline-block; background:#4f46e5; color:#fff; text-decoration:none; padding:10px 16px; border-radius:10px; font-size:13px; font-weight:600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    <p>${body}</p>
    <a href="/benchmark">Back to DockCheck</a>
  </div>
</body>
</html>`;

  return new NextResponse(html, {
    status: updated ? 200 : 404,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
