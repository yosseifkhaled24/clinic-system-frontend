"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { DoctorLayout } from "@/components/layout/DoctorLayout";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

import { getErrorMessage } from "@/lib/errors";
import { parseDateOnly } from "@/lib/dates";

import { privateNotesService } from "@/services/privateNotes.service";

import type { PrivateNote } from "@/types/privateNote";

/**
 * Phase 2 — one private note: read, edit, delete.
 *
 * The note is fetched by id through the identity-scoped show route, so
 * another doctor's note answers 404 here (indistinguishable from a
 * missing note). Delete requires an explicit confirmation dialog, and
 * the appointment link only renders while the visit still exists —
 * `appointment_id` is nulled (snapshot kept) when it was deleted.
 */
export default function DoctorNoteDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast, ToastElement } = useToast();

  const noteId = Number(params.id);
  const invalidId = !Number.isFinite(noteId);

  const [note, setNote] = useState<PrivateNote | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(() => {
    // No synchronous setState here: `isLoading` starts true on mount and
    // Retry sets it back to true in its click handler, so the effect
    // body never triggers a cascading render.
    privateNotesService
      .getById(noteId)
      .then((row) => {
        setNote(row);
        setDraft(row.content);
        setError("");
      })
      .catch((err) => {
        setError(getErrorMessage(err, "Unable to load this note."));
      })
      .finally(() => setIsLoading(false));
  }, [noteId]);

  useEffect(() => {
    if (invalidId) return;
    load();
  }, [load, invalidId]);

  const handleSave = async () => {
    const trimmed = draft.trim();

    if (!trimmed) {
      showToast("The note cannot be empty.", "error");
      return;
    }

    setIsSaving(true);

    try {
      const updated = await privateNotesService.update(noteId, trimmed);
      setNote(updated);
      setIsEditing(false);
      showToast("Private note updated.", "success");
    } catch (err) {
      showToast(
        getErrorMessage(err, "Unable to update the private note."),
        "error"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsSaving(true);

    try {
      await privateNotesService.remove(noteId);
      showToast("Private note deleted.", "success");
      router.push("/doctor/notes");
    } catch (err) {
      showToast(
        getErrorMessage(err, "Unable to delete the private note."),
        "error"
      );
      setIsSaving(false);
      setConfirmDelete(false);
    }
  };

  return (
    <DoctorLayout title="Private Note" description="Edit or delete this note">
      {ToastElement}

      <div className="mb-5">
        <button
          onClick={() => router.push("/doctor/notes")}
          className="text-sm font-semibold text-sky-600 transition hover:text-sky-700"
        >
          ← Back to notes
        </button>
      </div>

      {invalidId ? (
        <div className="py-16 text-center">
          <p className="text-sm font-medium text-red-500">Invalid note.</p>
        </div>
      ) : isLoading ? (
        <div className="flex flex-col items-center gap-4 py-24">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-500">Loading...</p>
        </div>
      ) : error || !note ? (
        <div className="py-16 text-center">
          <p className="text-sm font-medium text-red-500">
            {error || "Note not found."}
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
        <div className="space-y-5">

          {/* Visit context (server-held snapshot) */}
          <div className="rounded-2xl bg-slate-50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Visit context
                </p>
                <p className="mt-1 font-semibold text-slate-900">
                  {note.appointment_date
                    ? `${parseDateOnly(note.appointment_date).toLocaleDateString()}${
                        note.appointment_queue_number
                          ? ` · queue #${note.appointment_queue_number}`
                          : ""
                      }`
                    : "Archived visit — the appointment was deleted"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Author snapshot: {note.doctor.name}
                </p>
              </div>

              {note.appointment_id && (
                <Link
                  href={`/doctor/appointments/${note.appointment_id}`}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Open appointment
                </Link>
              )}
            </div>
          </div>

          {/* Content */}
          <div className="rounded-2xl border border-slate-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                Created {note.created_at} · Updated {note.updated_at}
              </p>
              {!isEditing && !confirmDelete && (
                <div className="flex gap-2">
                  <Button
                    onClick={() => setIsEditing(true)}
                    className="rounded-full px-5 text-sm"
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setConfirmDelete(true)}
                    className="rounded-full border border-red-200 px-5 text-sm text-red-600 hover:bg-red-50"
                  >
                    Delete
                  </Button>
                </div>
              )}
            </div>

            {isEditing ? (
              <div className="mt-4">
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  rows={10}
                  maxLength={5000}
                  className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-sky-400"
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-400">
                    {draft.length}/5000 characters
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setDraft(note.content);
                        setIsEditing(false);
                      }}
                      className="rounded-full border border-slate-200 px-5 text-sm"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleSave}
                      disabled={isSaving || !draft.trim()}
                      className="rounded-full px-5 text-sm disabled:opacity-50"
                    >
                      {isSaving ? "Saving..." : "Save changes"}
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {note.content}
              </p>
            )}
          </div>

          {/* Delete confirmation */}
          {confirmDelete && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
                <h2 className="text-2xl font-bold text-slate-900">
                  Delete private note
                </h2>
                <p className="mt-2 text-slate-500">
                  This permanently deletes the note for the visit on{" "}
                  <span className="font-semibold text-slate-900">
                    {note.appointment_date || "an archived visit"}
                  </span>
                  . This cannot be undone.
                </p>

                <div className="mt-6 flex justify-end gap-3">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setConfirmDelete(false)}
                    disabled={isSaving}
                  >
                    Keep note
                  </Button>
                  <Button
                    type="button"
                    onClick={handleDelete}
                    disabled={isSaving}
                    className="bg-red-600 hover:bg-red-700"
                  >
                    {isSaving ? "Deleting..." : "Delete note"}
                  </Button>
                </div>
              </div>
            </div>
          )}

        </div>
      )}
    </DoctorLayout>
  );
}
