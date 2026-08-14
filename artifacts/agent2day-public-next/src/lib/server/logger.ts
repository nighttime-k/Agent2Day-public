import "server-only";

import type { PublicDataErrorCategory } from "./errors";

export interface PublicServerLogEvent {
  route: string;
  operation: string;
  upstreamEndpointClass: string;
  status: number | "network_error";
  durationMs: number;
  errorCategory?: PublicDataErrorCategory;
}

export function logPublicServerEvent(event: PublicServerLogEvent): void {
  const record = { component: "agent2day-public-next", ...event };
  if (event.errorCategory) {
    console.error(JSON.stringify(record));
  } else {
    console.info(JSON.stringify(record));
  }
}
