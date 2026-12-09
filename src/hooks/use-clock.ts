import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { getBackend } from "@/lib/backend";

/** Hora atual no relógio do servidor, atualizada várias vezes por segundo. */
export function useServerNow(intervalMs = 250): number {
  const { data: offset = 0 } = useQuery({
    queryKey: ["clock-offset"],
    queryFn: () => getBackend().clockOffset(),
    staleTime: 10 * 60_000,
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now + offset;
}
