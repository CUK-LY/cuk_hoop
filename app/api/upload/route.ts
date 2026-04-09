import { NextResponse } from "next/server";
import { del, put } from "@vercel/blob";
import { sql } from "@/lib/db";

// Vercel Blob 的 server-side 上传建议使用 Node runtime。
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// For private store, `put()` usually returns `downloadUrl` that may include auth/token.
// Keep it as-is so the browser can render it.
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

export async function POST(req: Request) {
  try {
    await ensureFitPostsTable();

    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof (file as Blob).arrayBuffer !== "function") {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }

    // 单图覆盖：只维护 id=1
    const existing = await sql<{ url: string | null }>`
      SELECT url
      FROM fit_posts
      WHERE id = 1
      LIMIT 1
    `;
    const oldUrl = existing.rows[0]?.url ?? null;
    if (oldUrl) await del(oldUrl);

    const contentType = (file as Blob).type || "application/octet-stream";
    const name = (file as File).name || "fit.jpg";
    const ext =
      name.includes(".") && name.split(".").pop() ? name.split(".").pop() : "jpg";

    const pathname = `cleanfit/fit-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2)}.${ext}`;

    // 你的 Blob store 配置为 private 时，put() 不能使用 public access。
    // 对 private 存储，优先使用 downloadUrl（通常带 token，可用于 <img> 展示）。
    const blob = await put(pathname, file as Blob, {
      access: "private",
      contentType,
    });

    const baseUrl = (blob as { url?: string }).url;
    if (!baseUrl) {
      return NextResponse.json(
        { error: "Blob upload returned no base url", blobKeys: Object.keys(blob) },
        { status: 500 }
      );
    }

    const downloadUrl = (blob as { downloadUrl?: string }).downloadUrl ?? baseUrl;
    const blobUrl = toImgUrl(downloadUrl);

    await sql`
      INSERT INTO fit_posts (id, url, created_at)
      VALUES (1, ${blobUrl}, now())
      ON CONFLICT (id)
      DO UPDATE SET
        url = EXCLUDED.url,
        created_at = now()
    `;

    // 上传成功后再读一次，确保 id=1 已更新
    const updated = await sql<{ url: string | null }>`
      SELECT url
      FROM fit_posts
      WHERE id = 1
      LIMIT 1
    `;

    return NextResponse.json({
      url: updated.rows[0]?.url ?? blobUrl,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

