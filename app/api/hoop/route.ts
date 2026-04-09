import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

async function ensureHoopStatsTable() {
  // Using a tagged template literal so the SQL is treated as statement text.
  await sql`
    CREATE TABLE IF NOT EXISTS hoop_stats (
      id integer PRIMARY KEY,
      count bigint NOT NULL DEFAULT 0,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `;
}

function asSafeNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string") {
    try {
      return Number(BigInt(value));
    } catch {
      return 0;
    }
  }
  return 0;
}

export async function GET() {
  await ensureHoopStatsTable();

  const result = await sql<{ count: bigint }>`
    SELECT count
    FROM hoop_stats
    WHERE id = 1
    LIMIT 1
  `;

  return NextResponse.json({
    count: asSafeNumber(result.rows[0]?.count),
  });
}

export async function POST(req: Request) {
  await ensureHoopStatsTable();

  let payload: unknown = null;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const addRaw = (payload as { add?: unknown } | null)?.add;
  const add = typeof addRaw === "number" ? addRaw : Number(addRaw);
  if (!Number.isFinite(add)) {
    return NextResponse.json({ error: "`add` must be a number" }, { status: 400 });
  }

  const delta = Math.trunc(add);
  if (delta === 0) {
    const result = await sql<{ count: bigint }>`
      SELECT count FROM hoop_stats WHERE id = 1 LIMIT 1
    `;
    return NextResponse.json({ count: asSafeNumber(result.rows[0]?.count) });
  }

  // Single-row strategy: we always store totals in id=1.
  // The `count` column holds the TOTAL ball count, so we accumulate via addition.
  const result = await sql<{ count: bigint }>`
    INSERT INTO hoop_stats (id, count, updated_at)
    VALUES (1, ${delta}, now())
    ON CONFLICT (id)
    DO UPDATE SET
      count = GREATEST(hoop_stats.count + EXCLUDED.count, 0),
      updated_at = now()
    RETURNING count
  `;

  return NextResponse.json({
    count: asSafeNumber(result.rows[0]?.count),
  });
}

