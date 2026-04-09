import { NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  // Stream the blob server-side so private blobs can still render in <img>.
  const result = await sql<{ url: string | null }>`
    SELECT url
    FROM fit_posts
    WHERE id = 1
    LIMIT 1
  `;

  const blobUrl = result.rows[0]?.url ?? null;
  if (!blobUrl) {
    return NextResponse.json({ error: "No fit image" }, { status: 404 });
  }

  const blobRes = await get(blobUrl, { access: "private" });
  if (!blobRes) {
    return NextResponse.json({ error: "Blob not found" }, { status: 404 });
  }

  if (blobRes.statusCode !== 200) {
    return NextResponse.json({ error: "Blob unavailable" }, { status: 502 });
  }

  const contentType = blobRes.blob.contentType || "application/octet-stream";

  return new NextResponse(blobRes.stream, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      // Ensure mobile sees updates quickly.
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

