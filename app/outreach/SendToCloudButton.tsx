"use client";

import { useRef, useState } from "react";

declare global {
  interface Window {
    /** Present only inside the Bosun Android app (see android/). */
    BosunAndroid?: { postMessage(message: string): void };
  }
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Couldn't read that file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Hands a file to the phone's share sheet, where the user picks their cloud
 * app. No cloud credentials ever reach Bosun. Browsers that can't share the
 * file (most desktops, and some file types on Android) download it instead.
 */
export default function SendToCloudButton({
  label = "Send to cloud",
  getFile,
}: {
  label?: string;
  getFile: () => File | Promise<File>;
}) {
  const fileRef = useRef<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setMessage(null);
    try {
      const file = fileRef.current ?? (await getFile());
      if (window.BosunAndroid) {
        // Android WebViews have no share sheet of their own, so the app opens it.
        window.BosunAndroid.postMessage(
          JSON.stringify({ name: file.name, type: file.type, base64: await toBase64(file) })
        );
      } else if (navigator.canShare?.({ files: [file] })) {
        // Kept until the share works: if loading took so long that the
        // browser no longer counts the tap, a second tap shares instantly.
        fileRef.current = file;
        await navigator.share({ files: [file] });
        fileRef.current = null;
      } else {
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        setMessage("Downloaded. Add it from your cloud app.");
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "AbortError") {
        fileRef.current = null; // Share sheet closed without picking an app.
      } else if (name === "NotAllowedError") {
        setMessage("File ready. Tap again to send.");
      } else {
        setMessage(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        onClick={send}
        disabled={busy}
        className="min-h-10 rounded-md border border-card-border px-3 text-xs font-medium hover:border-accent disabled:opacity-50"
      >
        {busy ? "Preparing…" : label}
      </button>
      {message && (
        <span role="status" className="max-w-40 text-right text-xs text-muted">
          {message}
        </span>
      )}
    </span>
  );
}
