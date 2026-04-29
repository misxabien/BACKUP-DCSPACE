"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import { SearchWithClear } from "@/components/SearchWithClear";
import {
  ATTENDANCE_UPDATED_EVENT,
  formatEventDate,
  getCertificateStatus,
  getCurrentAttendanceUser,
  getRegisteredEventId,
  getRequirementStatus,
  getSelectedAttendanceEventId,
  readRegisteredEvents,
  readUserAttendanceRecords,
  setSelectedAttendanceEvent,
  type RegisteredEvent,
} from "@/lib/attendance";

type DisplayRow = {
  eventId: string;
  name: string;
  date: string;
  status: string;
  certificate: string;
};

export function AttendancePageContent() {
  const [registeredEvents, setRegisteredEvents] = useState<RegisteredEvent[]>([]);

  useEffect(() => {
    const syncFromStorage = () => {
      const events = readRegisteredEvents();
      setRegisteredEvents(Array.isArray(events) ? events : []);
      const selected = getSelectedAttendanceEventId();
      if (selected) {
      } else if (events.length > 0) {
        const fallbackId = getRegisteredEventId(events[0]);
        setSelectedAttendanceEvent(fallbackId);
      }
    };

    syncFromStorage();

    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === "dcspaceRegisteredEvents" || event.key.startsWith("dcspaceAttendanceRecords:")) {
        syncFromStorage();
      }
    };

    window.addEventListener("pageshow", syncFromStorage);
    window.addEventListener("storage", onStorage);
    window.addEventListener(ATTENDANCE_UPDATED_EVENT, syncFromStorage);

    return () => {
      window.removeEventListener("pageshow", syncFromStorage);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(ATTENDANCE_UPDATED_EVENT, syncFromStorage);
    };
  }, []);

  const displayedRecords = useMemo<DisplayRow[]>(() => {
    if (registeredEvents.length === 0) {
      return [];
    }
    const user = getCurrentAttendanceUser();
    const records = readUserAttendanceRecords(user);
    return registeredEvents.map((event) => {
      const eventId = getRegisteredEventId(event);
      const record = records[eventId];
      return {
        eventId,
        name: event.name || "Event",
        date: formatEventDate(event),
        status: getRequirementStatus(record, event),
        certificate: getCertificateStatus(record, event),
      };
    });
  }, [registeredEvents]);

  return (
    <>
      <header className="main__header">
        <div className="main__header-row">
          <h1 className="main__title">Attendance</h1>
          <SearchWithClear className="attendance-search" role="search" />
        </div>
      </header>

      <div className="main__grid-wrap">
        {displayedRecords.length > 0 ? (
          <section className="attendance-shell" aria-label="My events attendance">
            <div className="attendance-top">
              <h2 className="attendance-subtitle">My Events</h2>
            </div>

            <div className="table-wrap" aria-label="Attendance list">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th scope="col">Event Name</th>
                    <th scope="col">Date</th>
                    <th scope="col">Event Status</th>
                    <th scope="col">E-certificate</th>
                    <th scope="col" className="col-open" />
                  </tr>
                </thead>

                <tbody>
                  {displayedRecords.map((event) => (
                    <tr key={event.eventId}>
                      <td>{event.name}</td>
                      <td className="cell-muted">{event.date}</td>
                      <td className="cell-muted">{event.status}</td>
                      <td className="cert">{event.certificate}</td>
                      <td className="col-open">
                        <Link
                          href="/attendance/details"
                          className="open-btn open-btn--ghost"
                          onClick={() => {
                            setSelectedAttendanceEvent(event.eventId);
                          }}
                        >
                          View Details
                          <svg viewBox="0 0 24 24" fill="none" aria-hidden>
                            <path
                              d="M9 6l6 6-6 6"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="footer-controls" aria-label="Attendance filters">
              <div className="segmented" role="group" aria-label="Attendance controls">
                <button type="button">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path d="M4 7h16M6 12h12M8 17h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  Ascending
                </button>

                <button type="button">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M8 10l4-4 4 4M16 14l-4 4-4-4"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Descending
                </button>
              </div>
            </div>
          </section>
        ) : (
          <EmptyState message="No attendance records found yet. Once you join an event, you can track your attendance here." />
        )}
      </div>
    </>
  );
}
