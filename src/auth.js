import { api, getToken, onExpired, setToken } from './api.js';
import { API_URL } from './config.js';
import { PRIVACY_VERSION } from './privacy.js';
import { APP_REDIRECT, isApp, openLoginWindow } from './native.js';

let cachedUser;
export const forgetUser = () => (cachedUser = undefined);

// 성공하면 { error: null }, 실패하면 { error: { message } }
async function attempt(task) {
  try {
    await task();
    return { error: null };
  } catch (error) {
    return { error };
  }
}
async function start(path, json) {
  const { token } = await api(path, { method: 'POST', json });
  setToken(token);
  forgetUser();
}

export const signIn = (id, password) => attempt(() => start('/auth/login', { id, password }));

export async function signUp(id, password, name) {
  const { error } = await attempt(() => start('/auth/signup', { id, password, name, privacyVersion: PRIVACY_VERSION }));
  return { error, signedIn: !error };
}

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

// Google 로그인: 확인값(verifier)은 이 기기에만 두고, 돌아온 코드와 함께 보내야 로그인됨
export async function signInWithGoogle() {
  const verifier = hex(crypto.getRandomValues(new Uint8Array(32)));
  localStorage.setItem('class52-verifier', verifier);
  const challenge = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const back = isApp() ? APP_REDIRECT : location.origin + location.pathname;
  const url = `${API_URL}/auth/google/start?${new URLSearchParams({ return: back, challenge })}`;
  if (isApp()) await openLoginWindow(url);
  else location.assign(url);
  return { error: null };
}

export const finishGoogle = (code) => attempt(() => start('/auth/google/exchange', { code, verifier: localStorage.getItem('class52-verifier') }));

export const completeSignup = (id, name) => attempt(async () => {
  await api('/auth/complete', { method: 'POST', json: { id, name, privacyVersion: PRIVACY_VERSION } });
  forgetUser();
});

export async function cancelSignup() {
  const result = await attempt(() => api('/auth/cancel', { method: 'POST' }));
  if (!result.error) {
    setToken(null);
    cachedUser = null;
  }
  return result;
}

export async function signOut() {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  setToken(null);
  cachedUser = null;
}

export async function getCurrentUser() {
  if (cachedUser !== undefined) return cachedUser;
  if (!getToken()) return (cachedUser = null);
  try {
    cachedUser = await api('/me');
  } catch (error) {
    if (error.status !== 401) throw error;
    cachedUser = null;
  }
  return cachedUser;
}

export const isAdmin = (user) => user?.role === 'admin';
// Google로 들어와서 아직 동의·가입 요청을 하지 않은 상태
export const needsOnboarding = (user) => !!user && !isAdmin(user) && user.status === 'pending' && !user.privacy_agreed_at;
export const isApproved = (user) => isAdmin(user) || user?.status === 'approved';

export function onSignedOut(callback) {
  onExpired(() => {
    cachedUser = null;
    setTimeout(callback, 0);
  });
}
