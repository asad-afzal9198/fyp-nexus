// Keeps uploaded files in this browser (IndexedDB), so they can still be downloaded after a refresh

// Opens the browser's file database and runs one action in it
const run = (mode, action) =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open("fyp_mock_files", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("files", mode);
      const req = action(tx.objectStore("files"));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    };
  }).catch(() => null);

export const putFile = (id, file) => run("readwrite", (store) => store.put(file, id));
export const getFile = (id) => run("readonly", (store) => store.get(id));
export const deleteFile = (id) => run("readwrite", (store) => store.delete(id));
