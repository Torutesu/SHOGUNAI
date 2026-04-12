import { useState, useCallback, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { AgentAction, NewAgentAction } from "../types/agent";

export interface UseAgentActionsReturn {
  pendingActions: AgentAction[];
  executedActions: AgentAction[];
  enqueue: (action: NewAgentAction) => Promise<number>;
  approve: (actionId: number) => Promise<void>;
  dismiss: (actionId: number) => Promise<void>;
  getL2Pending: () => AgentAction | null;
  getL3Pending: () => AgentAction[];
  refresh: () => void;
}

export function useAgentActions(): UseAgentActionsReturn {
  const [pendingActions, setPendingActions] = useState<AgentAction[]>([]);
  const [executedActions, setExecutedActions] = useState<AgentAction[]>([]);

  const refresh = useCallback(() => {
    invoke<AgentAction[]>("get_pending_actions", { level: null })
      .then(setPendingActions)
      .catch(() => {});
    invoke<AgentAction[]>("get_action_history", { limit: 20 })
      .then(setExecutedActions)
      .catch(() => {});
  }, []);

  // Poll for pending actions every 5s
  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 5000);
    return () => clearInterval(interval);
  }, [refresh]);

  const enqueue = useCallback(async (action: NewAgentAction): Promise<number> => {
    const id = await invoke<number>("enqueue_agent_action", { action });
    refresh();
    return id;
  }, [refresh]);

  const approve = useCallback(async (actionId: number) => {
    await invoke("approve_action", { id: actionId });
    refresh();
  }, [refresh]);

  const dismiss = useCallback(async (actionId: number) => {
    await invoke("dismiss_action", { id: actionId });
    refresh();
  }, [refresh]);

  const getL2Pending = useCallback((): AgentAction | null => {
    return pendingActions.find((a) => a.level === "L2") || null;
  }, [pendingActions]);

  const getL3Pending = useCallback((): AgentAction[] => {
    return pendingActions.filter((a) => a.level === "L3");
  }, [pendingActions]);

  return { pendingActions, executedActions, enqueue, approve, dismiss, getL2Pending, getL3Pending, refresh };
}
