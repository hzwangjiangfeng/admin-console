import { withAccess, forbidden } from './auth.handlers';
import { delay, http, HttpResponse } from 'msw';
import { getCoverFileError } from '../utils/articles/cover';
import { mockStorageError, readMockImage, saveMockImage } from './data/storage';

const imagePath = '/api/uploads/images';

export const uploadHandlers = [
  http.post('*/api/admin/uploads/images', async ({ request }) => {
    const access = await withAccess('readonly', 'article:view', (_, can) =>
      can('article:create') || can('article:update')
        ? new HttpResponse(null, { status: 204 })
        : forbidden(),
    );
    if (!access.ok) return access;
    const formData = await request.formData().catch(() => null);
    const files = formData?.getAll('file') ?? [];
    const file = files[0];
    if (files.length !== 1 || typeof file === 'string') {
      return HttpResponse.json({ message: '请选择一张封面图片' }, { status: 400 });
    }
    const error = getCoverFileError(file);
    if (error) return HttpResponse.json({ message: error }, { status: 422 });

    if (import.meta.env.DEV && import.meta.env.MODE === 'development') await delay(3000);

    const id = globalThis.crypto.randomUUID();
    try {
      await saveMockImage(id, file);
    } catch {
      return mockStorageError();
    }
    return HttpResponse.json({ url: `${imagePath}/${id}` }, { status: 201 });
  }),
  http.get(`*${imagePath}/:id`, async ({ params }) => {
    try {
      const file = await readMockImage(String(params.id));
      if (!file) return new HttpResponse(null, { status: 404 });
      return HttpResponse.arrayBuffer(await file.arrayBuffer(), {
        headers: { 'Content-Type': file.type },
      });
    } catch {
      return mockStorageError();
    }
  }),
];
