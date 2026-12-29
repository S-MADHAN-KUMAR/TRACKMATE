"use client";
import { useEffect } from "react";
import type { TeamMeta } from "@/lib/services/issues";

/** Remembers each team's people, projects and labels, so the new issue dialog opens filled in while a fresh copy loads. */
export const metaByTeam = new Map<string, TeamMeta>();

export function useRememberMeta(teamId: string, meta: TeamMeta) {
  useEffect(() => { metaByTeam.set(teamId, meta); }, [teamId, meta]);
}
