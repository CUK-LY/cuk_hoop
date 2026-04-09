import { NextResponse } from "next/server";
import { del, put } from "@vercel/blob";
import { sql } from "@/lib/db";

// Vercel Blob server-side uploads should run in Node runtime.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toImgUrl(url: string): string {
  return url;
}

async function ensureFitPostsTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS fit_posts (
      id integer PRIMARY KEY,
      url text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `;
}

export async function GET() {
  await ensureFitPostsTable();

  const result = await sql<{ url: string | null }>`
    SELECT url
    FROM fit_posts
    WHERE id = 1
    LIMIT 1
  `;

  const url = result.rows[0]?.url ?? null;
  return NextResponse.json({
    url: url ? toImgUrl(url) : null,
  });
}

export async function POST(req: Request) {
  try {
    await ensureFitPostsTable();

    const form = await req.formData();
    const file = form.get("file");
    // `file` should be a `File` (which is a Blob). We keep runtime checks loose
    // to avoid edge-case differences between Node/edge runtimes.
    if (!file || typeof (file as Blob).arrayBuffer !== "function") {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }

    // Vercel Blob deletion is keyed by pathname or full URL.
    // We store the full `url` in DB; delete that first (id=1 only).
    const existing = await sql<{ url: string | null }>`
      SELECT url
      FROM fit_posts
      WHERE id = 1
      LIMIT 1
    `;
    const oldUrl = existing.rows[0]?.url ?? null;
    if (oldUrl) {
      await del(oldUrl);
    }

    const contentType = (file as Blob).type || "application/octet-stream";
    const name = (file as File).name || "fit.jpg";
    const ext =
      name.includes(".") && name.split(".").pop() ? name.split(".").pop() : "jpg";

    // Use a unique pathname so each upload results in a fresh blob.
    const pathname = `cleanfit/fit-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2)}.${ext}`;

    // 为一致性：private store 不能 put public
    const blob = await put(pathname, file as Blob, {
      access: "private",
      contentType,
    });

    const rawBlobUrl =
      (blob as { downloadUrl?: string }).downloadUrl ??
      (blob as { url?: string }).url;

    if (!rawBlobUrl) {
      return NextResponse.json(
        { error: "Blob upload returned no URL", blobKeys: Object.keys(blob) },
        { status: 500 }
      );
    }

    const downloadUrl = (blob as { downloadUrl?: string }).downloadUrl ?? rawBlobUrl;
    const blobUrl = toImgUrl(downloadUrl);

    await sql`
      INSERT INTO fit_posts (id, url, created_at)
      VALUES (1, ${blobUrl}, now())
      ON CONFLICT (id)
      DO UPDATE SET
        url = EXCLUDED.url,
        created_at = now()
    `;

    // Verify write immediately so the UI can rely on GET /api/fit.
    const updated = await sql<{ url: string | null }>`
      SELECT url
      FROM fit_posts
      WHERE id = 1
      LIMIT 1
    `;

    return NextResponse.json({
      url: updated.rows[0]?.url ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

