"use client";

import { useCallback, useEffect, useState } from "react";

import { DoctorLayout } from "@/components/layout/DoctorLayout";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

import { useVisibilityPoll } from "@/hooks/useVisibilityPoll";
import { getErrorMessage } from "@/lib/errors";
import { queueService } from "@/services/queue.service";

import type { DoctorQueueResponse, QueuePatient } from "@/types/queue";

/** Queue refresh cadence, matching the admin control center. */
const REFRESH_INTERVAL_MS = 15000;

/** HH:MM of a skip timestamp, or null when absent / unparsable. */
function skipTime(skippedAt?: string | null): string | null {
  if (!skippedAt) return null;

  const date = new Date(skippedAt);

  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
}

/**
 * Queue Skip & Recall — the linked doctor's OWN queue for today
 * (GET /api/doctor/queue, doctor-middleware scoped).
 *
 * Three clearly separated surfaces: the CURRENT patient (the only row
 * that can be skipped), the waiting list in queue-number order, and the
 * dedicated Skipped section where each patient can be recalled back to
 * their ORIGINAL queue position. Skip/Recall are POSTs against the
 * doctor-scoped endpoints; every action refetches the queue so the
 * server stays the source of truth (422/404 are surfaced as toasts).
 */
export default function DoctorQueuePage() {
  const [queue, setQueue] = useState<DoctorQueueResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const { showToast, ToastElement } = useToast();

  // No synchronous setState here: on mount `isLoading` already starts
  // true, and Retry sets it back to true in its click handler, so the
  // effect body never triggers a cascading render. Poll failures only
  // replace `error` — the last good queue stays on screen.
  const load = useCallback(() => {
    return queueService
      .mine()
      .then((data) => {
        setQueue(data);
        setError("");
      })
      .catch((err) => {
        setError(
          getErrorMessage(err, "Failed to load your queue.")
        );
      })
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // One refresh every REFRESH_INTERVAL_MS while the tab is visible —
  // paused when hidden, with one catch-up refresh on return.
  useVisibilityPoll(load, REFRESH_INTERVAL_MS);

  /**
   * Skip the currently called patient — confirmed first (the action
   * leaves the active turn), then refetched so the next waiting patient
   * and the Skipped section update together.
   */
  async function handleSkip(patient: QueuePatient) {
    if (busyId !== null) return;

    const confirmed = window.confirm(
      `Skip ${patient.patient.name} (#${patient.queue_number})? They will leave the current turn and can be recalled later.`
    );
    if (!confirmed) return;

    try {
      setBusyId(patient.id);

      await queueService.skip(patient.id);

      showToast(
        "Patient skipped. They moved to the Skipped section."
      );
      await load();
    } catch (err) {
      showToast(
        getErrorMessage(err, "Failed to skip the patient."),
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  /** Recall a skipped patient back into the waiting queue. */
  async function handleRecall(patient: QueuePatient) {
    if (busyId !== null) return;

    try {
      setBusyId(patient.id);

      await queueService.recall(patient.id);

      showToast("Patient recalled to the waiting queue.");
      await load();
    } catch (err) {
      showToast(
        getErrorMessage(err, "Failed to recall the patient."),
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  const isBusy = busyId !== null;

  const current = queue?.current ?? null;
  const waiting = queue?.waiting ?? [];
  const skipped = queue?.skipped ?? [];
  const completedToday = (queue?.finished ?? []).filter(
    (patient) => patient.status === "completed"
  ).length;

  return (
    <DoctorLayout title="Queue" description="Today's queue">
      {ToastElement}

      {isLoading ? (
        <div className="flex flex-col items-center gap-4 py-24">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-500">
            Loading...
          </p>
        </div>
      ) : queue === null ? (
        <div className="py-16 text-center">
          <p className="text-sm font-medium text-red-500">
            {error || "Failed to load your queue."}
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
          {/* Background refresh failure: keep the last good queue and
              surface the error as a banner instead of blanking it. */}
          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
              {error}
            </div>
          )}

          {/* Summary */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 p-5">
              <p className="text-sm text-slate-500">
                Waiting patients
              </p>
              <h3 className="mt-2 text-2xl font-bold text-slate-900">
                {waiting.length}
              </h3>
            </div>

            <div className="rounded-2xl bg-orange-50 p-5">
              <p className="text-sm text-orange-600">
                Skipped patients
              </p>
              <h3 className="mt-2 text-2xl font-bold text-orange-700">
                {skipped.length}
              </h3>
            </div>

            <div className="rounded-2xl bg-slate-50 p-5">
              <p className="text-sm text-slate-500">
                Completed today
              </p>
              <h3 className="mt-2 text-2xl font-bold text-slate-900">
                {completedToday}
              </h3>
            </div>
          </div>

          {/* Current patient — the only row with a Skip action */}
          <section>
            <h2 className="mb-4 text-lg font-bold text-slate-900 sm:text-xl">
              Current patient
            </h2>

            {current ? (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <span className="inline-flex rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
                      Now calling
                    </span>
                    <p className="mt-3 truncate text-xl font-bold text-slate-900">
                      <span className="mr-2 text-indigo-600">
                        #{current.queue_number}
                      </span>
                      {current.patient.name}
                    </p>
                    <p className="mt-1 truncate text-sm text-slate-500">
                      {current.patient.phone || "No phone on file"}
                    </p>
                  </div>

                  <button
                    onClick={() => handleSkip(current)}
                    disabled={isBusy}
                    className="self-start rounded-xl border border-red-200 bg-white px-5 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
                  >
                    {busyId === current.id
                      ? "Skipping..."
                      : "Skip patient"}
                  </button>
                </div>
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                No patient is being called right now.
              </p>
            )}
          </section>

          {/* Waiting — queue-number order, never skipped rows */}
          <section>
            <h2 className="mb-4 text-lg font-bold text-slate-900 sm:text-xl">
              Waiting patients
            </h2>

            {waiting.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                No patients are waiting.
              </p>
            ) : (
              <div className="space-y-3">
                {waiting.map((patient) => (
                  <div
                    key={patient.id}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        <span className="mr-2 text-sky-600">
                          #{patient.queue_number}
                        </span>
                        {patient.patient.name}
                      </p>
                      <p className="mt-1 truncate text-sm text-slate-500">
                        {patient.status === "arrived"
                          ? "Checked in — ready"
                          : "Awaiting check-in"}
                        {patient.patient.phone
                          ? ` · ${patient.patient.phone}`
                          : ""}
                      </p>
                    </div>

                    <span
                      className={`self-start rounded-full px-3 py-1 text-xs font-semibold sm:self-auto ${
                        patient.status === "arrived"
                          ? "bg-sky-100 text-sky-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {patient.status === "arrived"
                        ? "Ready"
                        : "Waiting"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Skipped — visually distinct from waiting/current, each row
              recallable back to its original queue position */}
          <section>
            <div className="mb-4 flex items-center gap-3">
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                Skipped patients
              </h2>
              <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
                {skipped.length}
              </span>
            </div>

            {skipped.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-orange-200 bg-orange-50/40 p-6 text-center text-sm text-slate-500">
                No skipped patients.
              </p>
            ) : (
              <div className="space-y-3">
                {skipped.map((patient) => {
                  const time = skipTime(patient.skipped_at);

                  return (
                    <div
                      key={patient.id}
                      className="flex flex-col gap-3 rounded-2xl border border-orange-200 bg-orange-50/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          <span className="mr-2 text-orange-600">
                            #{patient.queue_number}
                          </span>
                          {patient.patient.name}
                        </p>
                        <p className="mt-1 truncate text-sm text-slate-500">
                          Skipped{time ? ` at ${time}` : ""} ·{" "}
                          {patient.appointment_date}
                          {patient.patient.phone
                            ? ` · ${patient.patient.phone}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 self-start sm:self-auto">
                        <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
                          Skipped
                        </span>
                        <button
                          onClick={() => handleRecall(patient)}
                          disabled={isBusy}
                          className="rounded-xl border border-sky-200 bg-white px-4 py-2 text-sm font-medium text-sky-700 transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {busyId === patient.id
                            ? "Recalling..."
                            : "Recall"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </DoctorLayout>
  );
}
