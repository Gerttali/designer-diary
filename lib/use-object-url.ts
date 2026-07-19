"use client";

import { useEffect, useState } from "react";

/** Create a blob object URL that stays valid under React Strict Mode remounts. */
export function useObjectUrl(blob: Blob): string {
  const [url, setUrl] = useState("");

  useEffect(() => {
    const objectUrl = URL.createObjectURL(blob);
    // Intentional: recreate after Strict Mode cleanup remounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- object URL lifecycle
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);

  return url;
}
