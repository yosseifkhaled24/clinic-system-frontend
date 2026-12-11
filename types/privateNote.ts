/**
 * Phase 2 — doctor-private clinical notes and the explicit admin
 * transfer of their ownership.
 *
 * Shapes mirror the backend formatters EXACTLY
 * (DoctorPrivateNoteController::formatNote and
 * PrivateNoteTransferController::formatTransfer). No field is invented
 * here: the transfer API is identifier-only by design and never returns
 * note content, so nothing on this type can leak a note body either.
 */

export interface PrivateNote {
  id: number;

  /**
   * Null when the appointment was deleted — the note and its immutable
   * visit snapshot (date/queue) are deliberately retained.
   */
  appointment_id: number | null;
  appointment_date: string | null;
  appointment_queue_number: number | null;

  /**
   * The ORIGINAL author directory record. `id` becomes null if the
   * Doctor record itself was deleted, but `name` is an immutable
   * snapshot — an admin transfer moves ownership only, so this block
   * keeps identifying who wrote the note.
   */
  doctor: { id: number | null; name: string };

  content: string;
  created_at: string;
  updated_at: string;
}

/**
 * One append-only audit row of an explicit admin transfer.
 * Identifiers, counts and the admin's reason — never content.
 */
export interface PrivateNoteTransfer {
  id: number;
  admin: { id: number; name: string | null };
  source_doctor: { id: number; name: string } | null;
  destination_doctor: { id: number; name: string } | null;
  source_author_identity_id: number;
  destination_author_identity_id: number;
  note_ids: number[];
  note_count: number;
  reason: string;
  created_at: string;
}

export interface PrivateNoteTransferPayload {
  source_doctor_id: number;
  destination_doctor_id: number;
  /** At least 10 characters after trim (backend-enforced). */
  reason: string;
  /** Explicit confirmation — the backend refuses without it. */
  confirmed: true;
}

export interface PrivateNoteTransferResponse {
  message: string;
  data: {
    note_count: number;
    source: { id: number; name: string };
    destination: { id: number; name: string };
    reason: string;
    transfers: PrivateNoteTransfer[];
  };
}

/**
 * Count-only confirmation aid for the admin transfer UI. The endpoint
 * structurally has no content field, so the dialog can say "N notes
 * will move" without ever seeing what they say.
 */
export interface PrivateNoteSummary {
  doctor_id: number;
  doctor_name: string;
  note_count: number;
}
