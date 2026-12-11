"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { DoctorLayout } from "@/components/layout/DoctorLayout";
import { Button } from "@/components/ui/Button";

import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/errors";
import { cairoToday } from "@/lib/dates";

import { appointmentsService } from "@/services/appointments.service";
import { privateNotesService } from "@/services/privateNotes.service";

import type { Appointment, AppointmentsPage } from "@/types/appointment";
import type { PrivateNote } from "@/types/privateNote";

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
 * Phase 1/2 — the linked doctor's landing screen.
 *
 * Everything here comes from role-scoped endpoints: the appointment
 * index already returns only this doctor's clinical schedule (backend
 * `doctor_id` scope) and the notes list only this account's own notes
 * (author-identity scope). No admin data, no other doctor's rows.
 */
export default function DoctorOverviewPage() {
  const { user } = useAuth();

  const [todayPage, setTodayPage] = useState<AppointmentsPage | null>(null);
  const [allPage, setAllPage] = useState<AppointmentsPage | null>(null);
  const [notes, setNotes] = useState<PrivateNote[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const doctor = user?.doctor;

  const load = () => {
    // No synchronous setState here: on mount `isLoading` already starts
    // true, and Retry sets it back to true in its click handler, so the
    // effect body never triggers a cascading render.
    Promise.all([
      appointmentsService.getPage({ date: cairoToday(), per_page: 10, page: 1 }),
      appointmentsService.getPage({ per_page: 1, page: 1 }),
      privateNotesService.listOwn(),
    ])
      .then(([today, all, ownNotes]) => {
        setTodayPage(today);
        setAllPage(all);
        setNotes(ownNotes);
        setError("");
      })
      .catch((err) => {
        setError(getErrorMessage(err, "Unable to load the doctor panel."));
      })
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const todayAppointments = todayPage?.data ?? [];
  const recentNotes = notes.slice(0, 5);

  return (
    <DoctorLayout
      title="Doctor Panel"
      description={doctor?.name || user?.name || "Doctor"}
    >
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
      ) : (
        <div className="space-y-6 sm:space-y-8">

          {/* Stat cards */}
          <div className="grid gap-4 sm:gap-5 md:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 p-5 sm:p-6">
              <p className="text-sm text-slate-500">Today&apos;s appointments</p>
              <h3 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
                {todayPage?.total ?? 0}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {cairoToday()}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 p-5 sm:p-6">
              <p className="text-sm text-slate-500">My appointments</p>
              <h3 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
                {allPage?.total ?? 0}
              </h3>
              <p className="mt-1 text-xs text-slate-400">All time</p>
            </div>

            <div className="rounded-2xl bg-slate-50 p-5 sm:p-6">
              <p className="text-sm text-slate-500">Private notes</p>
              <h3 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
                {notes.length}
              </h3>
              <p className="mt-1 text-xs text-slate-400">Only visible to you</p>
            </div>
          </div>

          {/* Linked doctor profile */}
          {doctor && (
            <div className="rounded-2xl border border-sky-100 bg-sky-50 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-sky-700">
                  Linked doctor profile
                </p>
                <Link
                  href="/profile"
                  className="rounded-full border border-sky-200 bg-white px-4 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
                >
                  My account
                </Link>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <div>
                  <p className="text-xs text-slate-500">Name</p>
                  <p className="mt-1 font-semibold text-slate-900">{doctor.name}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Specialty</p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {doctor.specialty || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Email</p>
                  <p className="mt-1 break-all font-semibold text-slate-900">
                    {doctor.email || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Phone</p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {doctor.phone || "—"}
                  </p>
                </div>
                {doctor.bio && (
                  <div className="md:col-span-2 xl:col-span-3">
                    <p className="text-xs text-slate-500">Bio</p>
                    <p className="mt-1 text-sm text-slate-600">{doctor.bio}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Today's appointments */}
          <div>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                Today&apos;s appointments
              </h2>
              <Link
                href="/doctor/appointments"
                className="text-sm font-semibold text-sky-600 transition hover:text-sky-700"
              >
                View all
              </Link>
            </div>

            {todayAppointments.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No appointments scheduled for today.
              </p>
            ) : (
              <div className="space-y-3">
                {todayAppointments.map((appointment) => (
                  <Link
                    key={appointment.id}
                    href={`/doctor/appointments/${appointment.id}`}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4 transition hover:border-sky-300 hover:bg-sky-50/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        <span className="mr-2 text-sky-600">
                          #{appointment.queue_number}
                        </span>
                        {appointment.patient.name}
                      </p>
                      <p className="mt-1 truncate text-sm text-slate-500">
                        {appointment.service.name} · {appointment.doctor.name}
                      </p>
                    </div>

                    <span
                      className={`self-start rounded-full px-3 py-1 text-xs font-semibold capitalize sm:self-auto ${
                        statusStyles[appointment.status]
                      }`}
                    >
                      {appointment.status.replace("_", " ")}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Recent private notes */}
          <div>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                Recent private notes
              </h2>
              <Link
                href="/doctor/notes"
                className="text-sm font-semibold text-sky-600 transition hover:text-sky-700"
              >
                View all
              </Link>
            </div>

            {recentNotes.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                You have not written any private notes yet.
              </p>
            ) : (
              <div className="space-y-3">
                {recentNotes.map((note) => (
                  <Link
                    key={note.id}
                    href={`/doctor/notes/${note.id}`}
                    className="block rounded-2xl border border-slate-200 p-4 transition hover:border-sky-300 hover:bg-sky-50/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-500">
                        {note.appointment_date
                          ? `Visit ${note.appointment_date}${
                              note.appointment_queue_number
                                ? ` · queue #${note.appointment_queue_number}`
                                : ""
                            }`
                          : "Archived visit"}
                      </p>
                      <p className="text-xs text-slate-400">
                        Updated {note.updated_at}
                      </p>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm text-slate-700">
                      {note.content}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>

        </div>
      )}
    </DoctorLayout>
  );
}
