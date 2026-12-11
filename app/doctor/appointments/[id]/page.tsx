"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { DoctorLayout } from "@/components/layout/DoctorLayout";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

import { getErrorMessage } from "@/lib/errors";
import { parseDateOnly } from "@/lib/dates";

import { appointmentsService } from "@/services/appointments.service";
import { privateNotesService } from "@/services/privateNotes.service";

import type { Appointment } from "@/types/appointment";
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
 * Phase 1/2 — one appointment from the treating doctor's perspective.
 *
 * The backend allows the TREATING doctor (linked doctor_id match) to
 * open the row, and private notes are fetched through the
 * appointment-scoped doctor-only endpoint. The create form posts only
 * `content` — ownership is derived server-side from the account.
 */
export default function DoctorAppointmentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast, ToastElement } = useToast();

  const appointmentId = Number(params.id);
  const invalidId = !Number.isFinite(appointmentId);

  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [notes, setNotes] = useState<PrivateNote[]>([]);
  const [content, setContent] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(() => {
    // No synchronous setState here: `isLoading` starts true on mount and
    // Retry sets it back to true in its click handler, so the effect
    // body never triggers a cascading render.
    Promise.all([
      appointmentsService.getById(appointmentId),
      privateNotesService.listForAppointment(appointmentId),
    ])
      .then(([row, appointmentNotes]) => {
        setAppointment(row);
        setNotes(appointmentNotes);
        setError("");
      })
      .catch((err) => {
        setError(getErrorMessage(err, "Unable to load this appointment."));
      })
      .finally(() => setIsLoading(false));
  }, [appointmentId]);

  useEffect(() => {
    if (invalidId) return;
    load();
  }, [load, invalidId]);

  const handleCreate = async () => {
    const trimmed = content.trim();

    if (!trimmed) {
      showToast("The note cannot be empty.", "error");
      return;
    }

    setIsSaving(true);

    try {
      const note = await privateNotesService.create(appointmentId, trimmed);
      setNotes((current) => [note, ...current]);
      setContent("");
      showToast("Private note saved.", "success");
    } catch (err) {
      showToast(
        getErrorMessage(err, "Unable to save the private note."),
        "error"
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DoctorLayout title="Appointment" description="Visit details and private notes">
      {ToastElement}

      <div className="mb-5">
        <button
          onClick={() => router.push("/doctor/appointments")}
          className="text-sm font-semibold text-sky-600 transition hover:text-sky-700"
        >
          ← Back to appointments
        </button>
      </div>

      {invalidId ? (
        <div className="py-16 text-center">
          <p className="text-sm font-medium text-red-500">
            Invalid appointment.
          </p>
        </div>
      ) : isLoading ? (
        <div className="flex flex-col items-center gap-4 py-24">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-500">Loading...</p>
        </div>
      ) : error || !appointment ? (
        <div className="py-16 text-center">
          <p className="text-sm font-medium text-red-500">
            {error || "Appointment not found."}
          </p>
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

          {/* Visit summary */}
          <div className="rounded-2xl border border-slate-200 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Queue #{appointment.queue_number}
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-900">
                  {appointment.patient.name}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {parseDateOnly(appointment.appointment_date).toLocaleDateString()} ·{" "}
                  {appointment.service.name}
                </p>
              </div>

              <span
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold capitalize ${
                  statusStyles[appointment.status]
                }`}
              >
                {appointment.status.replace("_", " ")}
              </span>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Patient phone</p>
                <p className="mt-1 break-all text-sm font-semibold text-slate-900">
                  {appointment.patient.phone || "—"}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Patient email</p>
                <p className="mt-1 break-all text-sm font-semibold text-slate-900">
                  {appointment.patient.email || "—"}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Payment</p>
                <p className="mt-1 text-sm font-semibold capitalize text-slate-900">
                  {appointment.payment.status}
                  {appointment.payment.method ? ` · ${appointment.payment.method}` : ""}
                </p>
              </div>
            </div>

            {appointment.notes && (
              <div className="mt-4 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Appointment notes</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                  {appointment.notes}
                </p>
              </div>
            )}
          </div>

          {/* Private notes */}
          <div>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                Private notes
              </h2>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">
                {notes.length} · only visible to you
              </span>
            </div>

            {/* Create */}
            <div className="rounded-2xl border border-slate-200 p-4 sm:p-5">
              <label
                htmlFor="new-private-note"
                className="text-xs font-semibold text-slate-500"
              >
                Add a private note for this visit
              </label>
              <textarea
                id="new-private-note"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                rows={4}
                maxLength={5000}
                placeholder="Clinical observations, follow-up instructions, …"
                className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-sky-400"
              />
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-xs text-slate-400">
                  {content.length}/5000 characters
                </p>
                <Button
                  onClick={handleCreate}
                  disabled={isSaving || !content.trim()}
                  className="rounded-full px-6 disabled:opacity-50"
                >
                  {isSaving ? "Saving..." : "Save note"}
                </Button>
              </div>
            </div>

            {/* List */}
            {notes.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No private notes for this appointment yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {notes.map((note) => (
                  <Link
                    key={note.id}
                    href={`/doctor/notes/${note.id}`}
                    className="block rounded-2xl border border-slate-200 p-4 transition hover:border-sky-300 hover:bg-sky-50/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-500">
                        Updated {note.updated_at}
                      </p>
                      <span className="text-xs font-semibold text-sky-600">
                        Open & edit
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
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
