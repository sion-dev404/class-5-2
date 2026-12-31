// Cloudflare 서버에 요청 보내기
import { API_URL } from './config.js';

const KEY = 'class52-token';
export const getToken = () => localStorage.getItem(KEY);
export const setToken = (token) => (token ? localStorage.setItem(KEY, token) : localStorage.removeItem(KEY));

let expired = () => {};
export const onExpired = (callback) => (expired = callback);

export async function api(path, { method = 'GET', json, form, blob } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(API_URL + path, { method, headers, body: json ? JSON.stringify(json) : form });
  } catch {
    throw new Error('인터넷 연결을 확인해 주세요.');
  }
  if (res.ok && blob) return res.blob();
  const result = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) {
      setToken(null);
      expired();
    }
    throw Object.assign(new Error(result.error ?? `서버 오류 (${res.status})`), { status: res.status });
  }
  return result;
}
