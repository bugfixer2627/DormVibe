import type { Scene } from "@/shared/types";

export const demoDatabaseName = "dormvibe-portfolio-v1";
const storeName = "rooms";

export type RoomRecord = {
  format: 1;
  version: number;
  scene?: Scene;
};

export type RoomStorage = {
  transact<T>(id: string, change: (stored: unknown) => { value: T; record?: RoomRecord }): Promise<T>;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(demoDatabaseName, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(storeName); };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export const browserRoomStorage: RoomStorage = {
  async transact(id, change) {
    let db: IDBDatabase;
    try {
      db = await openDatabase();
    } catch {
      throw new Error("Browser storage is unavailable. Allow site data to save demo edits.");
    }
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        const read = store.get(id);
        let abortReason: unknown;
        let value: ReturnType<typeof change>["value"];
        tx.oncomplete = () => resolve(value);
        tx.onabort = () => reject(abortReason ?? new Error("Demo edits could not be saved on this browser."));
        read.onsuccess = () => {
          try {
            const result = change(read.result as unknown);
            value = result.value;
            if (result.record) store.put(result.record, id);
          } catch (error) {
            abortReason = error;
            tx.abort();
          }
        };
      });
    } finally {
      db.close();
    }
  },
};
