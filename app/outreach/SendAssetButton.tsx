"use client";

import type { MediaAsset } from "@/lib/supabase";
import SendToCloudButton from "./SendToCloudButton";

export default function SendAssetButton({ asset }: { asset: MediaAsset }) {
  return (
    <SendToCloudButton
      getFile={async () => {
        const res = await fetch(`/api/outreach/media/${asset.id}/file`);
        if (!res.ok) throw new Error("Couldn't load that file");
        return new File([await res.blob()], asset.file_name, { type: asset.content_type });
      }}
    />
  );
}
