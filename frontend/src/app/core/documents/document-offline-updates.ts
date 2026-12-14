interface StoredUpdate {
  id: number;
  room: string;
  bytes: Uint8Array;
}

const storeName = 'updates';

export class DocumentOfflineUpdates {
  private static database?: Promise<IDBDatabase>;
  private readonly room: string;

  constructor(userId: string, documentId: string) {
    this.room = `${userId}:${documentId.toLowerCase()}`;
  }

  async load(): Promise<StoredUpdate[]> {
    const db = await this.open();
    const transaction = db.transaction(storeName, 'readonly');
    const request = transaction.objectStore(storeName).index('room').getAll(this.room);
    return this.result(transaction, () => request.result);
  }

  async add(bytes: Uint8Array): Promise<number> {
    const db = await this.open();
    const transaction = db.transaction(storeName, 'readwrite', { durability: 'strict' });
    const request = transaction.objectStore(storeName).add({ room: this.room, bytes });
    return this.result(transaction, () => Number(request.result));
  }

  async remove(ids: number[]): Promise<void> {
    const db = await this.open();
    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    for (const id of ids) store.delete(id);
    return this.result(transaction, () => undefined);
  }

  private open(): Promise<IDBDatabase> {
    return DocumentOfflineUpdates.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('meshx-document-offline', 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(storeName, { keyPath: 'id', autoIncrement: true });
        store.createIndex('room', 'room');
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          DocumentOfflineUpdates.database = undefined;
          db.close();
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
    }).catch(error => {
      DocumentOfflineUpdates.database = undefined;
      throw error;
    });
  }

  private result<T>(transaction: IDBTransaction, value: () => T): Promise<T> {
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve(value());
      transaction.onabort = () => reject(transaction.error ?? new Error('Échec du stockage local.'));
    });
  }
}
