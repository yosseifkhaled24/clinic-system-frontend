"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { DoctorLayout } from "@/components/layout/DoctorLayout";
import { Button } from "@/components/ui/Button";

import { getErrorMessage } from "@/lib/errors";

import { privateNotesService } from "@/services/privateNotes.service";

import type { PrivateNote } from "@/types/privateNote";

/**
 * Phase 2 — the flat list of every private note this account owns.
 *
 * Ownership is the author identity (one per doctor-account
 * assignment), so this list follows the LOGIN, not just the doctor
 * directory record: after an admin transfer the previous owner sees an
 * empty list here and the destination doctor sees the moved notes.
 * Notes whose appointment was deleted keep their visit snapshot and
 * stay listed.
 */
export default function DoctorNotesPage() {
  const [notes, setNotes] = useState<PrivateNote[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const load = () => {
    // No synchronous setState here: on mount `isLoading` already starts
    // true, and Retry sets it back to true in its click handler.
    privateNotesService
      .listOwn()
      .then((ownNotes) => {
        setNotes(ownNotes);
        setError("");
      })
      .catch((err) => {
        setError(getErrorMessage(err, "Unable to load private notes."));
        setNotes([]);
      })
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <DoctorLayout title="Private Notes" description="Notes you authored — never visible to anyone else">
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
      ) : notes.length === 0 ? (
        <div className="py-12 text-center">
          <p className="rounded-2xl border border-dashed border-slate-200 p-10 text-sm text-slate-500">
            You have not written any private notes yet. Open one of your
            appointments to add one.
          </p>
          <Link href="/doctor/appointments">
            <Button className="mt-5 rounded-full px-6">Go to appointments</Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-500">
            {notes.length} note{notes.length === 1 ? "" : "s"}
          </p>

          {notes.map((note) => (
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
                    : "Archived visit (appointment deleted)"}
                </p>
                <p className="text-xs text-slate-400">Updated {note.updated_at}</p>
              </div>

              <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-slate-700">
                {note.content}
              </p>
            </Link>
          ))}
        </div>
      )}
    </DoctorLayout>
  );
}
