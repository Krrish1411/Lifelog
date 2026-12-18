import React, { createContext, useContext, useEffect, useState } from "react";

export interface ContextualSidebarPayload {
  id: string;
  title: string;
  onBack: () => void;
  content: React.ReactNode;
}

interface ContextualSidebarContextValue {
  contextual: ContextualSidebarPayload | null;
  setContextual: (payload: ContextualSidebarPayload | null) => void;
}

const ContextualSidebarContext = createContext<ContextualSidebarContextValue>({
  contextual: null,
  setContextual: () => {},
});

export function ContextualSidebarProvider({ children }: { children: React.ReactNode }) {
  const [contextual, setContextual] = useState<ContextualSidebarPayload | null>(null);
  return (
    <ContextualSidebarContext.Provider value={{ contextual, setContextual }}>
      {children}
    </ContextualSidebarContext.Provider>
  );
}

export function useContextualSidebarState() {
  return useContext(ContextualSidebarContext);
}

/**
 * Call inside any sub-app (Notes, Tasks, Calendar, Settings) to take over
 * Kinetic Bento's left sidebar slot with a pinned "← Back" header.
 */
export function useContextualSidebar(
  active: boolean,
  payload: ContextualSidebarPayload | null
) {
  const { setContextual } = useContext(ContextualSidebarContext);
  useEffect(() => {
    if (!active || !payload) {
      setContextual(null);
      return;
    }
    setContextual(payload);
    return () => setContextual(null);
  }, [active, payload?.id, payload?.title, payload?.content, payload?.onBack, setContextual]);
}
