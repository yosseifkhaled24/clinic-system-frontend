"use client";

import { useCallback, useEffect, useState } from "react";

import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

import { getErrorMessage } from "@/lib/errors";

import { doctorsService } from "@/services/doctors.service";
import { privateNotesService } from "@/services/privateNotes.service";

import type { Doctor } from "@/types/doctor";
import type {
  PrivateNoteSummary,
  PrivateNoteTransfer,
} from "@/types/privateNote";

const MIN_REASON_LENGTH = 10;

/**
 * Phase 2 — the admin surface for EXPLICIT private-note transfers.
 *
 * Contract kept visible in the UI, mirroring the backend exactly:
 *  - a transfer needs a source, a DIFFERENT destination that has a
 *    linked account, a reason of at least 10 characters and an
 *    explicit confirmation — nothing moves on a partial form;
 *  - the summary endpoint is COUNT-ONLY: this screen never fetches,
 *    renders or logs note content (the API does not provide it), and
 *    the audit trail below stores identifiers and reasons only.
 */
export default function DashboardPrivateNotesPage() {
  const { showToast, ToastElement } = useToast();

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [transfers, setTransfers] = useState<PrivateNoteTransfer[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const [sourceId, setSourceId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const [summary, setSummary] = useState<PrivateNoteSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadAudit = useCallback(() => {
    return privateNotesService
      .listTransfers()
      .then(setTransfers)
      .catch(() => {
        // The form stays usable even if the audit list fails to load;
        // the retry button below covers it.
      });
  }, []);

  // Initial load. `isLoading` already starts true, so this effect body
  // never sets state synchronously — every setState below happens in a
  // promise callback. Retry re-triggers it from its click handler.
  const loadAll = useCallback(() => {
    Promise.all([doctorsService.getAll(), loadAudit()])
      .then(([doctorList]) => {
        setDoctors(doctorList);
        setError("");
      })
      .catch((err) => {
        setError(getErrorMessage(err, "Unable to load doctors."));
      })
      .finally(() => setIsLoading(false));
  }, [loadAudit]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  /**
   * Source selection. The synchronous summary states move into this
   * event handler (allowed there) so the effect below only fetches —
   * no synchronous setState inside an effect.
   */
  const handleSourceChange = (value: string) => {
    setSourceId(value);
    setSummary(null);
    setSummaryError("");
    setSummaryLoading(value !== "");
  };

  // Count-only confirmation aid for the selected source. Refetching on
  // every source change keeps the number honest right before the
  // admin confirms. Loading state was already set by
  // handleSourceChange; this effect only fetches.
  useEffect(() => {
    if (!sourceId) return;

    let active = true;

    privateNotesService
      .getSummary(Number(sourceId))
      .then((result) => {
        if (active) {
          setSummary(result);
          setSummaryError("");
        }
      })
      .catch((err) => {
        if (active) {
          setSummary(null);
          setSummaryError(getErrorMessage(err, "Unable to load the note count."));
        }
      })
      .finally(() => {
        if (active) {
          setSummaryLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [sourceId]);

  const trimmedReason = reason.trim();
  const sameDoctor = sourceId !== "" && sourceId === destinationId;

  const canSubmit =
    sourceId !== "" &&
    destinationId !== "" &&
    !sameDoctor &&
    trimmedReason.length >= MIN_REASON_LENGTH &&
    confirmed &&
    !isSubmitting;

  const sourceDoctor = doctors.find((doctor) => String(doctor.id) === sourceId);
  const destinationDoctor = doctors.find(
    (doctor) => String(doctor.id) === destinationId
  );

  const handleConfirm = async () => {
    if (!canSubmit || !sourceDoctor || !destinationDoctor) return;

    setIsSubmitting(true);

    try {
      const response = await privateNotesService.createTransfer({
        source_doctor_id: sourceDoctor.id,
        destination_doctor_id: destinationDoctor.id,
        reason: trimmedReason,
        confirmed: true,
      });

      showToast(response.message, "success");

      // Reset the form and refresh both the count and the audit trail.
      setSourceId("");
      setDestinationId("");
      setReason("");
      setConfirmed(false);
      setSummary(null);
      setIsDialogOpen(false);

      await loadAudit();
    } catch (err) {
      showToast(
        getErrorMessage(err, "Unable to transfer the private notes."),
        "error"
      );
      setIsDialogOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title="Private Notes"
      description="Explicit transfer of historical note ownership"
    >
      {ToastElement}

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
              loadAll();
            }}
            className="mt-5 rounded-full px-6"
          >
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-8">

          {/* Transfer form */}
          <div className="rounded-2xl border border-slate-200 p-5 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
              Transfer private notes
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Moves every private note owned by the source doctor to the
              destination doctor&apos;s live account. Ownership changes; the
              original author name on each note does not. Nothing moves
              without a reason and an explicit confirmation.
            </p>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {/* Source */}
              <div>
                <label
                  htmlFor="transfer-source"
                  className="block text-xs font-semibold text-slate-500"
                >
                  Source doctor (notes leave this account)
                </label>
                <select
                  id="transfer-source"
                  value={sourceId}
                  onChange={(event) => handleSourceChange(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition focus:border-sky-400"
                >
                  <option value="">Select a doctor…</option>
                  {doctors.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>
                      {doctor.name}
                    </option>
                  ))}
                </select>

                {/* Count-only summary — the API never returns content */}
                {sourceId && (
                  <div className="mt-2 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                    {summaryLoading ? (
                      <span className="text-slate-500">Counting notes…</span>
                    ) : summaryError ? (
                      <span className="text-red-500">{summaryError}</span>
                    ) : summary ? (
                      <span className="text-slate-700">
                        <span className="font-bold text-slate-900">
                          {summary.note_count}
                        </span>{" "}
                        private note{summary.note_count === 1 ? "" : "s"} will
                        move from {summary.doctor_name}.
                      </span>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Destination */}
              <div>
                <label
                  htmlFor="transfer-destination"
                  className="block text-xs font-semibold text-slate-500"
                >
                  Destination doctor (notes arrive here)
                </label>
                <select
                  id="transfer-destination"
                  value={destinationId}
                  onChange={(event) => setDestinationId(event.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 outline-none transition focus:border-sky-400"
                >
                  <option value="">Select a doctor…</option>
                  {doctors.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>
                      {doctor.name}
                    </option>
                  ))}
                </select>

                {sameDoctor && (
                  <p className="mt-2 text-xs font-medium text-red-500">
                    Source and destination must be different doctors.
                  </p>
                )}
                {destinationId && !sameDoctor && (
                  <p className="mt-2 text-xs text-slate-500">
                    The destination must already have a linked account —
                    the backend refuses a doctor that has none.
                  </p>
                )}
              </div>
            </div>

            {/* Reason */}
            <div className="mt-4">
              <label
                htmlFor="transfer-reason"
                className="block text-xs font-semibold text-slate-500"
              >
                Reason (at least {MIN_REASON_LENGTH} characters — stored in
                the audit trail)
              </label>
              <textarea
                id="transfer-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                maxLength={1000}
                placeholder="e.g. Doctor left the clinic; historical notes handed to the replacement."
                className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-sky-400"
              />
              <p className="mt-1 text-xs text-slate-400">
                {trimmedReason.length}/1000 characters
                {trimmedReason.length > 0 &&
                  trimmedReason.length < MIN_REASON_LENGTH &&
                  ` · ${MIN_REASON_LENGTH - trimmedReason.length} more needed`}
              </p>
            </div>

            {/* Explicit confirmation */}
            <label className="mt-4 flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 accent-sky-600"
              />
              <span className="text-sm text-slate-600">
                I understand this moves ALL private notes owned by the source
                doctor (including historical ones) to the destination
                doctor&apos;s account, and I want to proceed.
              </span>
            </label>

            <div className="mt-5 flex justify-end">
              <Button
                onClick={() => setIsDialogOpen(true)}
                disabled={!canSubmit}
                className="rounded-full px-6 disabled:opacity-50"
              >
                Review transfer…
              </Button>
            </div>
          </div>

          {/* Confirmation dialog */}
          {isDialogOpen && sourceDoctor && destinationDoctor && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
                <h2 className="text-2xl font-bold text-slate-900">
                  Confirm transfer
                </h2>

                <div className="mt-4 space-y-3 rounded-2xl bg-slate-50 p-4 text-sm">
                  <p className="text-slate-700">
                    <span className="text-slate-500">From:</span>{" "}
                    <span className="font-semibold text-slate-900">
                      {sourceDoctor.name}
                    </span>
                  </p>
                  <p className="text-slate-700">
                    <span className="text-slate-500">To:</span>{" "}
                    <span className="font-semibold text-slate-900">
                      {destinationDoctor.name}
                    </span>
                  </p>
                  <p className="text-slate-700">
                    <span className="text-slate-500">Notes:</span>{" "}
                    <span className="font-semibold text-slate-900">
                      {summary ? summary.note_count : "—"}
                    </span>
                  </p>
                  <p className="text-slate-700">
                    <span className="text-slate-500">Reason:</span>{" "}
                    <span className="font-semibold text-slate-900">
                      {trimmedReason}
                    </span>
                  </p>
                </div>

                <p className="mt-3 text-xs text-slate-500">
                  Note content is never shown or copied — only ownership
                  moves, and this action is written to the audit trail.
                </p>

                <div className="mt-6 flex justify-end gap-3">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setIsDialogOpen(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    onClick={handleConfirm}
                    disabled={isSubmitting}
                    className="bg-sky-600 hover:bg-sky-700"
                  >
                    {isSubmitting ? "Transferring..." : "Transfer notes"}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Audit trail */}
          <div>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                Transfer history
              </h2>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">
                {transfers.length} entr{transfers.length === 1 ? "y" : "ies"}
              </span>
            </div>

            {transfers.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No transfers have been performed yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">When</th>
                      <th className="px-4 py-3">Admin</th>
                      <th className="px-4 py-3">From → To</th>
                      <th className="px-4 py-3">Notes</th>
                      <th className="px-4 py-3">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transfers.map((transfer) => (
                      <tr key={transfer.id} className="align-top">
                        <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                          {transfer.created_at}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">
                          {transfer.admin.name || `#${transfer.admin.id}`}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">
                          {transfer.source_doctor?.name || "Unknown"} →{" "}
                          {transfer.destination_doctor?.name || "Unknown"}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {transfer.note_count}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {transfer.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      )}
    </DashboardLayout>
  );
}
