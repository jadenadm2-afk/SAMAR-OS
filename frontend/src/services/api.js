import axios from 'axios';

/**
 * API client. The access token is kept in memory only (never in localStorage);
 * the refresh token lives in an httpOnly SameSite=Strict cookie scoped to /api/auth.
 */
let accessToken = null;
let refreshPromise = null;
let onSessionExpired = () => {};

export const setAccessToken = (t) => {
  accessToken = t;
};
export const getAccessToken = () => accessToken;
export const setSessionExpiredHandler = (fn) => {
  onSessionExpired = fn;
};

const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 60000 });

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  config.headers['Accept-Language'] = localStorage.getItem('samar.lang') || 'ar';
  return config;
});

export async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post('/api/auth/refresh', {}, { withCredentials: true })
      .then((res) => {
        accessToken = res.data.accessToken;
        return res.data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config || {};
    const status = error.response ? error.response.status : 0;
    const isAuthCall = (original.url || '').startsWith('/auth/');
    if (status === 401 && !original._retry && !isAuthCall) {
      original._retry = true;
      try {
        await refreshSession();
        original.headers.Authorization = `Bearer ${accessToken}`;
        return api(original);
      } catch (e) {
        accessToken = null;
        onSessionExpired();
      }
    }
    return Promise.reject(error);
  }
);

/** Extract a user-facing error message from an axios error. */
export function errorMessage(err, t) {
  const e = err && err.response && err.response.data && err.response.data.error;
  if (!e) return err && err.message === 'Network Error' ? (t ? t('common.offline') : 'Offline') : t ? t('common.error') : 'Error';
  if (e.details && Array.isArray(e.details) && e.details.length) {
    return `${e.message}: ${e.details.map((d) => (d.field ? `${d.field} — ${d.message}` : d.message)).join('، ')}`;
  }
  return e.message;
}

/** Download a binary response (Excel exports). */
export async function downloadFile(url, { params, method = 'get', data, filename } = {}) {
  const res = await api.request({ url, method, params, data, responseType: 'blob' });
  const disposition = res.headers['content-disposition'] || '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const name = filename || (match ? decodeURIComponent(match[1]) : 'download');
  const href = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}

export default api;
