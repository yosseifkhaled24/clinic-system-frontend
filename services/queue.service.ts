import api from "@/lib/axios";
import type { DoctorQueue, DoctorQueueResponse, QueueResponse } from "@/types/queue";
import { unwrapResponse } from "./response";

const emptyQueue: QueueResponse = {
  current: null,
  waiting: [],
  finished: [],
};

function normalizeQueue(
  response: QueueResponse
): QueueResponse {
  return {
    current: response.current ?? null,
    waiting: Array.isArray(response.waiting)
      ? response.waiting
      : [],
    finished: Array.isArray(response.finished)
      ? response.finished
      : [],
  };
}

function normalizeDoctorQueue(
  response: DoctorQueue
): DoctorQueue {
  return {
    doctor: response.doctor,
    ...normalizeQueue(response),
  };
}

/**
 * Queue Skip & Recall: the doctor's own queue is the shared three-bucket
 * shape plus the `skipped` bucket, normalized the same defensive way
 * (a missing key degrades to an empty list, never to undefined).
 */
function normalizeOwnQueue(
  response: Partial<DoctorQueueResponse>
): DoctorQueueResponse {
  return {
    current: response.current ?? null,
    waiting: Array.isArray(response.waiting)
      ? response.waiting
      : [],
    finished: Array.isArray(response.finished)
      ? response.finished
      : [],
    skipped: Array.isArray(response.skipped)
      ? response.skipped
      : [],
  };
}

export const queueService = {
  async today(doctorId: number) {
    const response = await api.get(`/queue/${doctorId}`);

    const queue = unwrapResponse<
      Partial<QueueResponse>
    >(response);

    return normalizeQueue({
      ...emptyQueue,
      ...queue,
    });
  },

  /**
   * All-doctors overview for the queue control center: one entry per
   * doctor (ordered by name), each with the same {current, waiting,
   * finished} buckets the single-doctor endpoint returns.
   */
  async all() {
    const response = await api.get("/queue");

    const queues = unwrapResponse<DoctorQueue[]>(response);

    return (Array.isArray(queues) ? queues : []).map(
      normalizeDoctorQueue
    );
  },

  /**
   * Queue Skip & Recall — the linked doctor's OWN queue for today
   * (GET /api/doctor/queue, doctor-middleware scoped): the shared
   * {current, waiting, finished} buckets plus `skipped`.
   */
  async mine(): Promise<DoctorQueueResponse> {
    const response = await api.get("/doctor/queue");

    const queue =
      unwrapResponse<Partial<DoctorQueueResponse>>(response);

    return normalizeOwnQueue(queue);
  },

  /**
   * Skip the CURRENTLY CALLED patient of the doctor's own today queue
   * (POST /api/doctor/queue/{id}/skip). The row is preserved on the
   * server; only status/skipped_at change. 422 when the patient is not
   * the current turn (or already skipped), 404 when the appointment is
   * not part of this doctor's queue.
   */
  async skip(appointmentId: number) {
    const response = await api.post(
      `/doctor/queue/${appointmentId}/skip`
    );

    return unwrapResponse<{ message: string }>(response);
  },

  /**
   * Recall a SKIPPED patient back into the active queue (POST
   * /api/doctor/queue/{id}/recall). The same queue row is restored at
   * its original queue number — never a new appointment or duplicate
   * entry. 422 when the patient is not currently skipped.
   */
  async recall(appointmentId: number) {
    const response = await api.post(
      `/doctor/queue/${appointmentId}/recall`
    );

    return unwrapResponse<{ message: string }>(response);
  },
};