"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { DoctorLayout } from "@/components/layout/DoctorLayout";
import { Button } from "@/components/ui/Button";

import { getErrorMessage } from "@/lib/errors";

import { appointmentsService } from "@/services/appointments.service";

import type { Appointment, AppointmentsPage } from "@/types/appointment";

const statusStyles: Record<Appointment["status"], string> = {
  pending: "bg-amber-100 text-amber-700",
  arrived: "bg-sky-100 text-sky-700",
  in_progress: "bg-indigo-100 text-indigo-700",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-slate-200 text-slate-600",
  no_show: "bg-red-100 text-red-700",
  skipped: "bg-orange-100 text-orange-700",
};

/**
 * Phase 1/2 — the linked doctor's clinical schedule.
 *
 * Uses the SAME paginated GET /api/appointments contract as the admin
 * and patient screens; the backend scopes the rows to this doctor's
 * `doctor_id`, so no extra client-side filtering of foreign rows is
 * needed (or trusted).
 */
export default function DoctorAppointmentsPage() {
  const [page, setPage] = useState(1);
  const [date, setDate] = useState("");

  const [result, setResult] = useState<AppointmentsPage | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    // No synchronous setState here: `isLoading` starts true on mount and
    // is set back to true by the user-initiated handlers below (filter,
    // pagination, retry), so effect runs never trigger a cascading
    // render while still giving every interaction a loading state.
    return appointmentsService
      .getPage({
        page,
        per_page: 15,
        date: date || undefined,
      })
      .then((response) => {
        setResult(response);
        setError("");
      })
      .catch((err) => {
        setError(getErrorMessage(err, "Unable to load appointments."));
        setResult(null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [page, date]);

  useEffect(() => {
    load();
  }, [load]);

  const appointments = result?.data ?? [];

  return (
    <DoctorLayout title="My Appointments" description="Your clinical schedule">
      {/* Filters */}
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label
            htmlFor="doctor-date-filter"
            className="block text-xs font-semibold text-slate-500"
          >
            Filter by day
          </label>
          <input
            id="doctor-date-filter"
            type="date"
            value={date}
            onChange={(event) => {
              setIsLoading(true);
              setDate(event.target.value);
              setPage(1);
            }}
            className="mt-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition focus:border-sky-400"
          />
        </div>

        {date && (
          <button
            onClick={() => {
              setIsLoading(true);
              setDate("");
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
          >
            Clear
          </button>
        )}

        {result && (
          <p className="ml-auto text-sm text-slate-500">
            {result.total} appointment{result.total === 1 ? "" : "s"}
          </p>
        )}
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center gap-4 py-24">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-500">Loading...</p>
        </div>
      ) : error ? (
        <div className="py-16 text-center">
          <p className="text-sm font-medium text-red-500">{error}</p>
          <Button
            onClick={() => {
              setIsLoading(true);
              load();
            }}
            className="mt-5 rounded-full px-6"
          >
            Retry
          </Button>
        </div>
      ) : appointments.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
          No appointments found{date ? ` for ${date}` : ""}.
        </p>
      ) : (
        <div className="space-y-3">
          {appointments.map((appointment) => (
            <div
              key={appointment.id}
              className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4 transition hover:border-sky-300 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">
                  <span className="mr-2 text-sky-600">
                    #{appointment.queue_number}
                  </span>
                  {appointment.patient.name}
                </p>
                <p className="mt-1 truncate text-sm text-slate-500">
                  {appointment.appointment_date} · {appointment.service.name}
                  {appointment.patient.phone ? ` · ${appointment.patient.phone}` : ""}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                    statusStyles[appointment.status]
                  }`}
                >
                  {appointment.status.replace("_", " ")}
                </span>

                <Link href={`/doctor/appointments/${appointment.id}`}>
                  <Button
                    variant="ghost"
                    className="rounded-full border border-slate-200 px-4 text-xs sm:text-sm"
                  >
                    Open
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {result && result.last_page > 1 && (
        <div className="mt-6 flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            disabled={!result.prev_page_url || isLoading}
            onClick={() => {
              setIsLoading(true);
              setPage((current) => Math.max(1, current - 1));
            }}
            className="rounded-full border border-slate-200 px-5 disabled:opacity-40"
          >
            Previous
          </Button>

          <span className="text-sm text-slate-500">
            Page {result.current_page} of {result.last_page}
          </span>

          <Button
            variant="ghost"
            disabled={!result.next_page_url || isLoading}
            onClick={() => {
              setIsLoading(true);
              setPage((current) => current + 1);
            }}
            className="rounded-full border border-slate-200 px-5 disabled:opacity-40"
          >
            Next
          </Button>
        </div>
      )}
    </DoctorLayout>
  );
}
