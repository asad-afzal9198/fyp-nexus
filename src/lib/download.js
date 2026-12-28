// Downloads files from the API

import { api } from "./api";

// Makes the browser save a file
function save(blob, fileName) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

// When a file request fails, the server's message arrives as a blob too; turn it
// back into JSON so errorMessage() can show it
async function request(config) {
  try {
    return await api.request({ ...config, responseType: "blob" });
  } catch (err) {
    if (err.response?.data instanceof Blob) {
      try {
        err.response.data = JSON.parse(await err.response.data.text());
      } catch {
        err.response.data = null;
      }
    }
    throw err;
  }
}

// File name chosen by the server, if there is one
const serverName = (res, fallback) => /filename="([^"]+)"/.exec(res.headers["content-disposition"] || "")?.[1] || fallback;

// Files are protected, so download through the API (with the token) and save the blob
export async function downloadFile(url, fileName) {
  const res = await request({ url });
  save(res.data, fileName);
}

// GET a file the server names itself, e.g. students-SE-2026.xlsx. Returns that name.
export async function getDownload(url, params, fallbackName) {
  const res = await request({ url, params });
  const name = serverName(res, fallbackName);
  save(res.data, name);
  return name;
}

// POST a body and save the file the server sends back
export async function postDownload(url, body, fallbackName) {
  const res = await request({ url, method: "post", data: body });
  save(res.data, serverName(res, fallbackName));
}
