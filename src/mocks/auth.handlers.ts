import { http, HttpResponse } from 'msw';
import { isRecord } from '../api/request';
import { demoCredentials, demoSessionCookie, demoUser } from './authDemo';

function signedIn() {
  return document.cookie.split('; ').includes(`${demoSessionCookie}=active`);
}

function writeSession(maxAge: number) {
  document.cookie = `${demoSessionCookie}=active; Path=/; SameSite=Lax; Max-Age=${maxAge}`;
}

const unauthorized = () =>
  HttpResponse.json({ code: 'UNAUTHENTICATED', message: '请登录后继续' }, { status: 401 });

export const authHandlers = [
  http.post('*/api/auth/login', async ({ request }) => {
    const input: unknown = await request.json().catch(() => null);
    if (
      !isRecord(input) ||
      input.username !== demoCredentials.username ||
      input.password !== demoCredentials.password
    ) {
      return HttpResponse.json({ message: '用户名或密码错误' }, { status: 401 });
    }
    writeSession(8 * 60 * 60);
    return HttpResponse.json(demoUser);
  }),
  http.get('*/api/auth/me', () => (signedIn() ? HttpResponse.json(demoUser) : unauthorized())),
  http.post('*/api/auth/logout', () => {
    writeSession(0);
    return new HttpResponse(null, { status: 204 });
  }),
  http.all('*/api/admin/*', () => (signedIn() ? undefined : unauthorized())),
];
