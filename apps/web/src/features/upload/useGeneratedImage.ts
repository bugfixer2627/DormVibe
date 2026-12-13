import { useEffect, useState } from "react";

import { useAuthStore } from "@/features/auth/store";
import { api } from "@/shared/api";

const imagePath = /^\/transform-room\/images\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;

export function useGeneratedImage(path: string | undefined) {
  const ownerId = useAuthStore((state) => state.user?.id);
  const [image, setImage] = useState<{ path: string; ownerId: string; url: string }>();

  useEffect(() => {
    if (!ownerId || !path || !imagePath.test(path)) return;
    const controller = new AbortController();
    let url: string | undefined;
    void api.upload.getGeneratedImage(path, controller.signal).then((blob) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setImage({ path, ownerId, url });
    }).catch(() => {
      if (!controller.signal.aborted) setImage(undefined);
    });

    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [ownerId, path]);

  return image && image.path === path && image.ownerId === ownerId ? image.url : undefined;
}
