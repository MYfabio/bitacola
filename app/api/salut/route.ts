import { NextResponse } from "next/server";
import { pool } from "@/lib/db/client";

/** Healthcheck (Docker o Railway): viu i amb base de dades. */
export async function GET() {
  try {
    await pool().query("SELECT 1");
    return NextResponse.json({ status: "ok", ts: new Date().toISOString() });
  } catch {
    return NextResponse.json({ status: "db" }, { status: 503 });
  }
}
