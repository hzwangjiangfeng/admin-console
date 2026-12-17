import { HttpResponse } from 'msw';
import { articleStore } from './articles';
import { channelStore } from './channels';
import { createUserStore, userStore } from './users';

const memoryData = { articleStore, channelStore, userStore };
const memoryImages = new Map<string, Blob>();
export type MockData = typeof memoryData;
type StoreMode = 'readonly' | 'readwrite';

let connection: Promise<IDBDatabase> | undefined;

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('admin-console.mock', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('records');
      request.result.createObjectStore('images');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(
  name: 'records' | 'images',
  mode: StoreMode,
  run: (store: IDBObjectStore, setResult: (result: T) => void) => void,
) {
  connection ??= openDatabase().catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  const database = await connection;
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(name, mode);
    let result: T;
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error);
    run(transaction.objectStore(name), (value) => {
      result = value;
    });
  });
}

export function mockStorageError() {
  return HttpResponse.json(
    { code: 'MOCK_STORAGE_ERROR', message: '无法读写本地演示数据，请检查浏览器存储设置后重试' },
    { status: 503 },
  );
}

export function withMockData(mode: StoreMode, run: (data: MockData) => Response) {
  if (import.meta.env.MODE === 'test') return run(memoryData);

  return transact<Response>('records', mode, (store, setResult) => {
    const request = store.get('data');
    request.onsuccess = () => {
      const data = (request.result as MockData | undefined) ?? structuredClone(memoryData);
      data.userStore ??= createUserStore();
      data.articleStore.reviews ??= [];
      data.articleStore.nextReviewId ??= 1;
      for (const article of data.articleStore.articles) article.reviewRound ??= 0;
      const response = run(data);
      if (mode === 'readwrite' && response.ok) store.put(data, 'data');
      setResult(response);
    };
  }).catch(mockStorageError);
}

export async function saveMockImage(id: string, image: Blob) {
  if (import.meta.env.MODE === 'test') {
    memoryImages.set(id, image);
    return;
  }

  await transact<void>('images', 'readwrite', (store) => store.put(image, id));
}

export async function readMockImage(id: string) {
  if (import.meta.env.MODE === 'test') return memoryImages.get(id);

  return transact<Blob | undefined>('images', 'readonly', (store, setResult) => {
    const request = store.get(id);
    request.onsuccess = () => setResult(request.result as Blob | undefined);
  });
}
