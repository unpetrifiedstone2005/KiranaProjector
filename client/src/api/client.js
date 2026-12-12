import axios from 'axios';

/**
 * One configured axios instance for the whole app.
 *
 * The response interceptor does two jobs, so components never touch axios details:
 *  - success: unwraps to the API envelope { success, data, meta }
 *  - failure: rejects with a plain Error carrying the server's { code, message, details },
 *    or a friendly message when the server can't be reached at all
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const apiError = error.response?.data?.error;
    let message = apiError?.message;
    if (!message) {
      message =
        error.code === 'ECONNABORTED'
          ? 'The request timed out. Please try again.'
          : 'Cannot reach the KiranaIQ server. Is the API running?';
    }
    const normalized = new Error(message);
    normalized.status = error.response?.status ?? 0;
    normalized.code = apiError?.code ?? 'NETWORK_ERROR';
    normalized.details = apiError?.details ?? [];
    return Promise.reject(normalized);
  }
);

/** Turns API validation details into { fieldName: message } for inline form errors. */
export function fieldErrorsFrom(error) {
  return Object.fromEntries((error?.details ?? []).map((d) => [d.field, d.message]));
}

export default api;
