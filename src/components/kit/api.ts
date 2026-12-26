import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

const DROPPED = "The connection dropped. Check your internet and try again.";

/** One place for every request to our own server. Refusals come back as errors people can read. */
export async function call<T>(url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error(DROPPED);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error?.message ?? "That did not work. Try again, or call us."), { code: data?.error?.code });
  return data as T;
}

export const messageOf = (err: unknown) => (err instanceof Error ? err.message : "That did not work. Try again.");

/** The short name of a refusal, for the few a form can help with. */
export const codeOf = (err: unknown) => (err instanceof Error && "code" in err ? err.code : undefined);

export function useLoad<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      setData(await call<T>(url));
      setError("");
    } catch (err) {
      setError(messageOf(err));
    }
  }, [url]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the request returns
    void reload();
  }, [reload]);
  return { data, error, reload };
}

const onHash = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};
/** The private key after the # in a link. The browser never sends that part to a server. Null until the page is live. */
export const usePrivateKey = () => useSyncExternalStore(onHash, () => window.location.hash.slice(1), () => null);

const MAX_PHOTO_EDGE = 1600;

/** Redraws the photo smaller. This also drops the location and phone details stored inside camera files. */
async function toWebPhoto(file: File, type: "image/webp" | "image/jpeg") {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name} did not open as a photo. Save it as JPG or PNG and add it again.`);
  });
  const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let url = canvas.toDataURL(type, 0.82);
  // A browser that cannot write WebP hands back a PNG, which is far larger.
  if (!url.startsWith(`data:${type}`)) url = canvas.toDataURL("image/jpeg", 0.82);
  return { mimeType: url.slice(5, url.indexOf(";")), contentBase64: url.split(",")[1] };
}

const asBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error(`${file.name} did not open.`));
    reader.readAsDataURL(file);
  });

/** A paper to send with a form. Photos are redrawn smaller, which also drops the location stored in them. */
export async function readPaper(file: File) {
  const photo = file.type.startsWith("image/");
  const body = photo ? await toWebPhoto(file, "image/jpeg") : { mimeType: file.type, contentBase64: await asBase64(file) };
  return { filename: file.name.slice(-200), ...body };
}

type Kind = "public_listing_media" | "inspection_photo" | "agreement" | "verification_evidence";

/** Saves files against a flat or a listing and returns their ids. */
export async function saveFiles(kind: Kind, entityId: string, files: File[]): Promise<string[]> {
  const ids: string[] = [];
  for (const file of files) {
    const photo = file.type.startsWith("image/");
    const body = photo ? await toWebPhoto(file, "image/webp") : { mimeType: file.type, contentBase64: await asBase64(file) };
    const { documentId } = await call<{ documentId: string }>("/api/v1/documents", {
      classification: kind,
      ownerEntityType: kind === "public_listing_media" ? "listing" : "property",
      ownerEntityId: entityId,
      originalFilename: photo ? `photo-${ids.length + 1}.${body.mimeType.split("/")[1]}` : file.name.slice(-200),
      ...body,
      accessPolicy: kind === "public_listing_media" ? "public_approved" : "private",
    });
    ids.push(documentId);
  }
  return ids;
}

export const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
export const optional = (data: FormData, key: string) => text(data, key) || undefined;
export const paise = (data: FormData, key: string) => Math.round(Number(data.get(key) || 0) * 100);
export const files = (data: FormData, key: string) => data.getAll(key).filter((f): f is File => f instanceof File && f.size > 0);
