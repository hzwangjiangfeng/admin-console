import type { AxiosResponse } from 'axios';
import { ApiError, toApiError } from '../lib/apiError';

export async function request<T>(
  run: () => Promise<AxiosResponse<unknown>>,
  read: (response: AxiosResponse<unknown>) => T,
): Promise<T> {
  try {
    return read(await run());
  } catch (error) {
    throw toApiError(error);
  }
}

export function invalidResponse(status: number) {
  return new ApiError(
    '接口响应格式异常，请检查 API 地址、Mock 或后端配置',
    status,
    'INVALID_RESPONSE',
  );
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
export const isPositiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
export const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
export const isTimestamp = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value));
