import { connection, NextResponse } from "next/server";

/** Which build is live, so an open tab can tell it's out of date and offer a reload. */
export async function GET() {
  await connection();
  return NextResponse.json({ build: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" }, { headers: { "cache-control": "no-store" } });
}
