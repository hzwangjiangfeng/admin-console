import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { demoUser } from '../mocks/authDemo';
import { handlers } from '../mocks/handlers';
export const server = setupServer(
  http.get('*/api/auth/me', () => HttpResponse.json(demoUser)),
  ...handlers,
);
