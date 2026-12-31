// 공통 도우미
export class Fail extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export const now = () => new Date().toISOString();
export const later = (seconds) => new Date(Date.now() + seconds * 1000).toISOString();
export const clean = (value, max) => String(value ?? '').trim().slice(0, max);

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

// 비밀번호는 PBKDF2 로 섞어서만 저장 ("소금:결과")
export async function hashPassword(password, salt = randomToken().slice(0, 32)) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
  return `${salt}:${hex(bits)}`;
}
export const checkPassword = async (password, stored) => !!stored && (await hashPassword(password, stored.split(':')[0])) === stored;
export const bodyOf = async (request) => (await request.json().catch(() => null)) ?? {};
