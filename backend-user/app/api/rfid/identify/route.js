import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { sanitizeUser } from "@/lib/auth-helpers";

function withCors(response) {
  response.headers.set("Access-Control-Allow-Origin", "*");
  response.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  response.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  return response;
}

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function OPTIONS() {
  return withCors(new NextResponse(null, { status: 204 }));
}

export async function POST(request) {
  try {
    const body = await request.json();
    const rfidNumber = String(body.rfidNumber || "").trim();
    if (!rfidNumber) {
      return withCors(NextResponse.json({ error: "rfidNumber is required." }, { status: 400 }));
    }

    const db = await getDb();
    const user = await db.collection("users").findOne({
      rfidNumber: { $regex: `^${escapeRegex(rfidNumber)}$`, $options: "i" },
    });

    if (!user) {
      return withCors(NextResponse.json({ error: "RFID tag not found." }, { status: 404 }));
    }

    return withCors(
      NextResponse.json(
        { user: sanitizeUser(user) },
        { status: 200 },
      ),
    );
  } catch (error) {
    return withCors(
      NextResponse.json(
        { error: "Failed to identify RFID tag.", details: error instanceof Error ? error.message : "Unknown error" },
        { status: 500 },
      ),
    );
  }
}
