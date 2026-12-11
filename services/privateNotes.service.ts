import api from "@/lib/axios";
import type {
  PrivateNote,
  PrivateNoteSummary,
  PrivateNoteTransfer,
  PrivateNoteTransferPayload,
  PrivateNoteTransferResponse,
} from "@/types/privateNote";
import { unwrapCollection, unwrapResponse } from "./response";

/**
 * Phase 2 — doctor-private clinical notes plus the admin-only transfer
 * of their ownership.
 *
 * Two clearly separated halves:
 *
 *  - DOCTOR: every route sits behind the backend `doctor` middleware
 *    (role AND a linked Doctor record), and the author is always derived
 *    server-side from the authenticated account — nothing here ever sends
 *    a doctor_id/author_id.
 *  - ADMIN: identifier-only transfer endpoints. They return counts,
 *    ids and reasons — never note content — so this service cannot leak
 *    a note body even by accident.
 */
export const privateNotesService = {
  /* ── Doctor (own notes) ─────────────────────────────────────────── */

  /** GET /doctor/private-notes — every note the caller owns, newest first. */
  async listOwn(): Promise<PrivateNote[]> {
    const response = await api.get("/doctor/private-notes");
    return unwrapCollection<PrivateNote>(response);
  },

  /** GET /doctor/appointments/{id}/private-notes — notes for ONE visit. */
  async listForAppointment(appointmentId: number): Promise<PrivateNote[]> {
    const response = await api.get(
      `/doctor/appointments/${appointmentId}/private-notes`
    );
    return unwrapCollection<PrivateNote>(response);
  },

  async getById(id: number): Promise<PrivateNote> {
    const response = await api.get(`/doctor/private-notes/${id}`);
    return unwrapResponse<PrivateNote>(response);
  },

  /** POST — multiple notes per appointment are supported. */
  async create(appointmentId: number, content: string): Promise<PrivateNote> {
    const response = await api.post(
      `/doctor/appointments/${appointmentId}/private-notes`,
      { content }
    );
    return unwrapResponse<PrivateNote>(response);
  },

  async update(id: number, content: string): Promise<PrivateNote> {
    const response = await api.patch(`/doctor/private-notes/${id}`, {
      content,
    });
    return unwrapResponse<PrivateNote>(response);
  },

  /** DELETE — answers 204 with an empty body. */
  async remove(id: number): Promise<void> {
    await api.delete(`/doctor/private-notes/${id}`);
  },

  /* ── Admin (transfer of ownership; never returns content) ───────── */

  /** GET /private-note-transfers — the audit trail, newest first (cap 100). */
  async listTransfers(): Promise<PrivateNoteTransfer[]> {
    const response = await api.get("/private-note-transfers");
    return unwrapCollection<PrivateNoteTransfer>(response);
  },

  async createTransfer(
    payload: PrivateNoteTransferPayload
  ): Promise<PrivateNoteTransferResponse> {
    const response = await api.post("/private-note-transfers", payload);
    return unwrapResponse<PrivateNoteTransferResponse>(response);
  },

  /** Count-only summary feeding the confirmation dialog. */
  async getSummary(doctorId: number): Promise<PrivateNoteSummary> {
    const response = await api.get(
      `/doctors/${doctorId}/private-note-summary`
    );
    return unwrapResponse<PrivateNoteSummary>(response);
  },
};
