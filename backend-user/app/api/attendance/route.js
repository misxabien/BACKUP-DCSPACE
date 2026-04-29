import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAuth } from "@/lib/route-auth";

function withCors(response) {
  response.headers.set("Access-Control-Allow-Origin", "*");
  response.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  return response;
}

export async function OPTIONS() {
  return withCors(new NextResponse(null, { status: 204 }));
}

export async function GET(request) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.error) {
      return withCors(NextResponse.json({ error: authResult.error }, { status: authResult.status }));
    }

    const db = await getDb();
    const attendance = await db
      .collection("attendance_logs")
      .find({ userId: authResult.user._id.toString() })
      .sort({ eventDate: -1 })
      .toArray();

    return withCors(NextResponse.json({ attendance }, { status: 200 }));
  } catch (error) {
    return withCors(NextResponse.json(
      { error: "Failed to fetch attendance logs.", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    ));
  }
}

function formatAttendanceTime(date) {
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

export async function POST(request) {
  try {
    const authResult = await requireAuth(request);
    if (authResult.error) {
      return withCors(NextResponse.json({ error: authResult.error }, { status: authResult.status }));
    }

    const body = await request.json();
    const eventId = String(body.eventId || "").trim();
    const eventName = String(body.eventName || "").trim();
    const eventDate = String(body.eventDate || "").trim();
    const scannedRfid = String(body.rfidNumber || "").replace(/\s+/g, "").toLowerCase();
    const userRfid = String(authResult.user?.rfidNumber || "").replace(/\s+/g, "").toLowerCase();

    if (!eventId) {
      return withCors(NextResponse.json({ error: "eventId is required." }, { status: 400 }));
    }
    if (!scannedRfid) {
      return withCors(NextResponse.json({ error: "rfidNumber is required." }, { status: 400 }));
    }
    if (!userRfid || scannedRfid !== userRfid) {
      return withCors(NextResponse.json({ error: "RFID card does not match the signed-in account." }, { status: 400 }));
    }

    const db = await getDb();
    const userId = authResult.user._id.toString();
    const now = new Date();
    const currentTime = formatAttendanceTime(now);
    const attendanceLogs = db.collection("attendance_logs");
    const existingRecord = await attendanceLogs.findOne({ userId, eventId });
    const taps = Array.isArray(existingRecord?.taps)
      ? [...existingRecord.taps]
      : existingRecord?.tapIn || existingRecord?.tapOut
      ? [{ tapIn: existingRecord.tapIn || "", tapOut: existingRecord.tapOut || "" }]
      : [];

    const lastTapPair = taps[taps.length - 1];
    let tapType = "tap in";
    if (!lastTapPair || lastTapPair.tapOut) {
      taps.push({ tapIn: currentTime, tapOut: "" });
      tapType = "tap in";
    } else {
      lastTapPair.tapOut = currentTime;
      tapType = "tap out";
    }

    const firstPair = taps[0] || {};
    const nextRecord = {
      userId,
      eventId,
      eventName: eventName || existingRecord?.eventName || "Event Name",
      eventDate: eventDate || existingRecord?.eventDate || "",
      studentNumber: String(authResult.user.studentNumber || ""),
      rfidNumber: String(authResult.user.rfidNumber || ""),
      taps,
      tapIn: firstPair.tapIn || "",
      tapOut: firstPair.tapOut || "",
      updatedAt: now.toISOString(),
      createdAt: existingRecord?.createdAt || now.toISOString(),
    };

    await attendanceLogs.updateOne(
      { userId, eventId },
      { $set: nextRecord },
      { upsert: true },
    );

    return withCors(NextResponse.json({
      message: `${nextRecord.eventName} ${tapType} recorded at ${currentTime}.`,
      tapType,
      currentTime,
      record: nextRecord,
    }, { status: 200 }));
  } catch (error) {
    return withCors(NextResponse.json(
      { error: "Failed to record attendance tap.", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    ));
  }
}
