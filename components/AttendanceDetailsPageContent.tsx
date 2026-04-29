"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  ATTENDANCE_UPDATED_EVENT,
  REGISTERED_EVENTS_KEY,
  type AttendanceRecord,
  type AttendanceUser,
  type RegisteredEvent,
  downloadAttendanceCertificate,
  formatEventDate,
  getCertificateStatus,
  getCurrentAttendanceUser,
  getRegisteredEventId,
  getRequirementStatus,
  getSelectedAttendanceEventId,
  readRegisteredEvents,
  readUserAttendanceRecords,
  recordRfidAttendanceTap,
} from "@/lib/attendance";

type AttendanceDetail = {
  event: RegisteredEvent;
  record?: AttendanceRecord;
  user: AttendanceUser;
};

const placeholderEvent: RegisteredEvent = {
  name: "Event Name",
};

function readSelectedAttendanceDetail(): AttendanceDetail {
  const user = getCurrentAttendanceUser();
  const registeredEvents = readRegisteredEvents();
  const selectedEventId = getSelectedAttendanceEventId();

  const event =
    registeredEvents.find((registeredEvent) => getRegisteredEventId(registeredEvent) === selectedEventId) ||
    registeredEvents[0] ||
    placeholderEvent;

  const records = readUserAttendanceRecords(user);
  const record = records[getRegisteredEventId(event)];

  return { event, record, user };
}

export function AttendanceDetailsPageContent() {
  const scannerInputRef = useRef<HTMLInputElement>(null);
  const autoSubmitTimeoutRef = useRef<number | null>(null);
  const lastProcessedTapRef = useRef<{ value: string; at: number }>({ value: "", at: 0 });

  const [rfidInput, setRfidInput] = useState("");
  const [scanMessage, setScanMessage] = useState("");
  const [detail, setDetail] = useState<AttendanceDetail | null>(null);

  const refreshDetail = useCallback(() => {
    setDetail(readSelectedAttendanceDetail());
  }, []);

  const focusScanner = useCallback(() => {
    window.setTimeout(() => {
      scannerInputRef.current?.focus();
    }, 50);
  }, []);

  useEffect(() => {
    refreshDetail();
    focusScanner();

    const handleStorage = (event: StorageEvent) => {
      if (!event.key || event.key === REGISTERED_EVENTS_KEY || event.key.startsWith("dcspaceAttendanceRecords:")) {
        refreshDetail();
      }
    };

    window.addEventListener("pageshow", refreshDetail);
    window.addEventListener("pageshow", focusScanner);
    window.addEventListener("storage", handleStorage);
    window.addEventListener(ATTENDANCE_UPDATED_EVENT, refreshDetail);
    window.addEventListener("click", focusScanner);

    return () => {
      if (autoSubmitTimeoutRef.current) {
        window.clearTimeout(autoSubmitTimeoutRef.current);
      }
      window.removeEventListener("pageshow", refreshDetail);
      window.removeEventListener("pageshow", focusScanner);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(ATTENDANCE_UPDATED_EVENT, refreshDetail);
      window.removeEventListener("click", focusScanner);
    };
  }, [refreshDetail, focusScanner]);

  const event = detail?.event || placeholderEvent;
  const record = detail?.record;
  const user = detail?.user;

  const requirementStatus = getRequirementStatus(record, event);
  const certificateStatus = getCertificateStatus(record, event);
  const savedTapRows =
    record?.taps?.length
      ? record.taps
      : record?.tapIn || record?.tapOut
      ? [{ tapIn: record.tapIn, tapOut: record.tapOut }]
      : [];

  const handleDownload = () => {
    if (!user) return;
    downloadAttendanceCertificate(event, user, record);
  };

  const processRfidTap = useCallback(async (rawValue: string) => {
    const scannedRfid = rawValue.trim();
    if (!scannedRfid) {
      focusScanner();
      return;
    }
    const normalized = scannedRfid.replace(/\s+/g, "").toLowerCase();
    const now = Date.now();
    const elapsedSinceLastTap = now - lastProcessedTapRef.current.at;
    // Prevent duplicate processing from scanner Enter + auto-submit firing together.
    if (lastProcessedTapRef.current.value === normalized && elapsedSinceLastTap < 1200) {
      return;
    }
    lastProcessedTapRef.current = { value: normalized, at: now };

    const registeredEvents = readRegisteredEvents();
    const result = await recordRfidAttendanceTap(scannedRfid, registeredEvents, getRegisteredEventId(event));

    setScanMessage(result.message === "No registered event found for attendance." ? "" : result.message);
    setRfidInput("");
    refreshDetail();
    focusScanner();
  }, [event, focusScanner, refreshDetail]);

  const handleRfidSubmit = (submitEvent: FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    void processRfidTap(rfidInput);
  };

  return (
    <div className="details-wrap">
      <form className="rfid-scan-form" onSubmit={handleRfidSubmit}>
        <label className="rfid-scan-field" htmlFor="rfidScanInput">
          <span>Tap RFID</span>
          <input
            id="rfidScanInput"
            ref={scannerInputRef}
            className="rfid-scan-input"
            type="text"
            value={rfidInput}
            onChange={(inputEvent) => {
              const nextValue = inputEvent.target.value;
              setRfidInput(nextValue);

              if (autoSubmitTimeoutRef.current) {
                window.clearTimeout(autoSubmitTimeoutRef.current);
              }

              // RFID scanners usually type fast; when input stabilizes, submit automatically.
              autoSubmitTimeoutRef.current = window.setTimeout(() => {
                void processRfidTap(nextValue);
              }, 180);
            }}
            onKeyDown={(keyboardEvent) => {
              if (keyboardEvent.key === "Enter") {
                keyboardEvent.preventDefault();
                if (autoSubmitTimeoutRef.current) {
                  window.clearTimeout(autoSubmitTimeoutRef.current);
                }
                void processRfidTap(rfidInput);
              }
            }}
            placeholder="Tap card or type RFID then press Enter"
            autoComplete="off"
            aria-label="RFID scanner input"
          />
        </label>
        <button className="rfid-scan-submit" type="submit">
          Record Tap
        </button>
      </form>

      <div className="details-top">
        <div className="event-block">
          <h2 className="event-block__title">{event.name || "Event Name"}</h2>

          {scanMessage && <p className="rfid-scan-message">{scanMessage}</p>}
        </div>

        <Link href="/attendance" className="details-back">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 6L9 12L15 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M19 6L13 12L19 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Go Back
        </Link>
      </div>

      <section className="attendance-detail-summary" aria-label="Attendance details">
        {/* Summary details intentionally removed as requested */}
      </section>

      <div className="details-table-wrap details-table-wrap--desktop" aria-label="Attendance records">
        <table className="detail-table detail-table--desktop">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Student No.</th>
              <th scope="col">Tap IN</th>
              <th scope="col">Tap OUT</th>
              <th scope="col" className="col-status">
                Attendance<br />Requirement Status
              </th>
              <th scope="col" className="col-cert">
                E-Certificate<br />Status
              </th>
            </tr>
          </thead>

          <tbody>
            {savedTapRows.map((tap, index) => (
              <tr key={`${index}-${tap.tapIn}-${tap.tapOut}`}>
                <td>{index === 0 ? formatEventDate(event) : ""}</td>
                <td>{index === 0 ? user?.studentNumber || "2025-0000" : ""}</td>
                <td>
                  <input className="tap-time-input" value={tap.tapIn || ""} readOnly placeholder="--:--:-- --" />
                </td>
                <td>
                  <input className="tap-time-input" value={tap.tapOut || ""} readOnly placeholder="--:--:-- --" />
                </td>
                <td className="col-status">{index === 0 ? requirementStatus : ""}</td>
                <td className="col-cert">
                  {index === 0 ? (
                    certificateStatus === "Download" ? (
                      <button className="cert-download" type="button" onClick={handleDownload}>
                        Download
                      </button>
                    ) : (
                      certificateStatus
                    )
                  ) : (
                    ""
                  )}
                </td>
              </tr>
            ))}

            {savedTapRows.length === 0 && (
              <tr>
                <td>{formatEventDate(event)}</td>
                <td>{user?.studentNumber || "2025-0000"}</td>
                <td>
                  <input className="tap-time-input" value="" readOnly placeholder="--:--:-- --" />
                </td>
                <td>
                  <input className="tap-time-input" value="" readOnly placeholder="--:--:-- --" />
                </td>
                <td className="col-status">{requirementStatus}</td>
                <td className="col-cert">{certificateStatus}</td>
              </tr>
            )}

            {Array.from({ length: Math.max(0, 5 - savedTapRows.length) }).map((_, index) => (
              <tr className="detail-empty-row" key={index}>
                <td colSpan={6} aria-hidden="true" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </div>
  );
}