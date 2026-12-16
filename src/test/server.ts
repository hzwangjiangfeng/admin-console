import { setupServer } from 'msw/node';
import { authHandlers } from '../mocks/auth.handlers';
import { handlers } from '../mocks/handlers';
export const server = setupServer(...authHandlers, ...handlers);
