import { http, HttpResponse } from 'msw';
import type { Channel } from '../types/channels';
import { parseArticleId } from '../utils/articles/listParams';
import { validateChannelName } from '../utils/channels';
import { withAccess, forbidden } from './auth.handlers';

const endpoint = '*/api/admin/channels';
const error = (status: number, code: string, message: string) =>
  HttpResponse.json({ code, message }, { status });
const invalidInput = () => error(422, 'VALIDATION_ERROR', '请检查频道信息');
const notFound = () => error(404, 'CHANNEL_NOT_FOUND', '频道不存在');

async function readInput(request: Request, allowed: string[]) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, 'BAD_REQUEST', '请求格式错误');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalidInput();
  const input = body as Record<string, unknown>;
  const keys = Object.keys(input);
  if (keys.length === 0 || keys.some((key) => !allowed.includes(key))) return invalidInput();
  return input;
}

function readName(value: unknown, channels: Channel[], id?: number) {
  if (typeof value !== 'string') return invalidInput();
  const name = value.trim();
  const message = validateChannelName(name);
  if (message) return error(422, 'INVALID_CHANNEL_NAME', message);
  if (channels.some((channel) => channel.id !== id && channel.name === name))
    return error(409, 'CHANNEL_NAME_CONFLICT', '频道名称已存在');
  return name;
}

export const channelHandlers = [
  http.get(endpoint, () =>
    withAccess('readonly', 'channel:view', ({ articleStore, channelStore }) => {
      const counts = new Map<number, number>();
      for (const { channelId } of articleStore.articles) {
        counts.set(channelId, (counts.get(channelId) ?? 0) + 1);
      }
      return HttpResponse.json({
        items: channelStore.channels.map((channel) => ({
          ...channel,
          articleCount: counts.get(channel.id) ?? 0,
        })),
      });
    }),
  ),
  http.post(endpoint, async ({ request }) => {
    const input = await readInput(request, ['name']);
    if (input instanceof Response) return input;
    return withAccess('readwrite', 'channel:create', ({ channelStore }) => {
      const name = readName(input.name, channelStore.channels);
      if (typeof name !== 'string') return name;
      const now = new Date().toISOString();
      const channel = {
        id: channelStore.nextId++,
        name,
        enabled: true,
        createdAt: now,
        updatedAt: now,
      };
      channelStore.channels.push(channel);
      return HttpResponse.json(channel, { status: 201 });
    });
  }),
  http.patch(`${endpoint}/:id`, async ({ params, request }) => {
    const input = await readInput(request, ['name', 'enabled']);
    if (input instanceof Response) return input;
    return withAccess('readwrite', 'channel:view', ({ channelStore }, can) => {
      if (
        ('name' in input && !can('channel:update')) ||
        ('enabled' in input && !can('channel:toggle'))
      )
        return forbidden();
      const id = parseArticleId(String(params.id));
      const channel = channelStore.channels.find((item) => item.id === id);
      if (!channel) return notFound();

      const name = Object.hasOwn(input, 'name')
        ? readName(input.name, channelStore.channels, channel.id)
        : channel.name;
      if (typeof name !== 'string') return name;
      const enabled = Object.hasOwn(input, 'enabled') ? input.enabled : channel.enabled;
      if (typeof enabled !== 'boolean') return invalidInput();

      Object.assign(channel, { name, enabled, updatedAt: new Date().toISOString() });
      return HttpResponse.json(channel);
    });
  }),
  http.delete(`${endpoint}/:id`, ({ params }) =>
    withAccess('readwrite', 'channel:delete', ({ articleStore, channelStore }) => {
      const id = parseArticleId(String(params.id));
      const index = channelStore.channels.findIndex((channel) => channel.id === id);
      if (index === -1) return notFound();
      if (articleStore.articles.some((article) => article.channelId === id))
        return error(409, 'CHANNEL_IN_USE', '频道仍有关联文章，无法删除');
      channelStore.channels.splice(index, 1);
      return new HttpResponse(null, { status: 204 });
    }),
  ),
];
