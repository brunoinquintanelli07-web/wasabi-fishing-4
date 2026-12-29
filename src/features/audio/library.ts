/**
 * Songs that a player adds to the radio from their own computer. They are kept
 * in this browser only (IndexedDB): nothing is uploaded nor shared.
 */
export interface OwnSong {
  id: number;
  title: string;
  file: Blob;
}

const STORE = "songs";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("wasabi-radio", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export const listOwnSongs = () => run<OwnSong[]>("readonly", (store) => store.getAll());

export const addOwnSong = (file: File) =>
  run("readwrite", (store) => store.add({ title: file.name.replace(/\.[^.]+$/, ""), file }));

export const removeOwnSong = (id: number) => run("readwrite", (store) => store.delete(id));
