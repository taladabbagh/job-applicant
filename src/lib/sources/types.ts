import type { Profile } from "../profile-schema";
import type { NormalizedPosting } from "../repo";
import type { DiscoverySettings } from "../types";

export interface SourceContext {
  settings: DiscoverySettings;
  profile: Profile;
  log: (msg: string) => void;
}

export interface SourceAdapter {
  id: string;
  label: string;
  kind: "company" | "aggregator" | "community" | "keyed";
  homepage: string;
  description: string;
  coverage: string;
  /** Env vars required. Adapter is skipped when missing. */
  requiresEnv?: string[];
  /** Terms the source asks consumers to respect. Shown in the UI. */
  terms?: string;
  enabledByDefault: boolean;
  fetch(ctx: SourceContext): Promise<NormalizedPosting[]>;
}
