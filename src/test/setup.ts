/// <reference types="node" />
import { webcrypto } from 'node:crypto';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, beforeAll, afterAll, vi } from 'vitest';
import { server } from './server';
import { resetArticleStore } from '../mocks/data/articles';
import { resetChannelStore } from '../mocks/data/channels';
import { createUserStore, userStore } from '../mocks/data/users';
import { demoSessionCookie } from '../mocks/authDemo';
Object.defineProperty(crypto, 'subtle', { value: webcrypto.subtle, configurable: true });
beforeEach(() => {
  Object.assign(userStore, createUserStore());
  userStore.accounts[0].sessionId = 'test-admin';
  document.cookie = demoSessionCookie + '=test-admin; Path=/';
});
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  resetArticleStore();
  resetChannelStore();
});
afterAll(() => server.close());
import { cleanup } from '@testing-library/react';
afterEach(cleanup);
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
HTMLElement.prototype.scrollIntoView = vi.fn();
// CodeMirror measures text selections using layout APIs that jsdom does not implement.
Range.prototype.getClientRects = () => document.body.getClientRects();
Range.prototype.getBoundingClientRect = () => new DOMRect();
const originalComputedStyle = window.getComputedStyle;
window.getComputedStyle = (element) => originalComputedStyle(element);
