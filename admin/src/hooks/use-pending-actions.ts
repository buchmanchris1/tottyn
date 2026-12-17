import { useState } from "react";

export function usePendingActions<Action extends string>() {
  const [pending, setPending] = useState(new Map<string, Action>());

  function markPending(key: string, action?: Action) {
    setPending((current) => {
      const next = new Map(current);
      if (action === undefined) next.delete(key);
      else next.set(key, action);
      return next;
    });
  }

  return { pending, markPending };
}
