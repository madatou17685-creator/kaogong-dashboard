import type { BlueprintEditError } from "@kg/db";

/** Server Action 的返回状态；客户端 useActionState 共用 */
export interface SettingsActionState {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: BlueprintEditError[];
}

export const INITIAL_SETTINGS_ACTION_STATE: SettingsActionState = {
  status: "idle",
};
