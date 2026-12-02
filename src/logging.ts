export interface RequestLogEntry {
  ts: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
}

export type RequestLogger = (entry: RequestLogEntry) => void;

export function structuredLogger(entry: RequestLogEntry): void {
  console.log(JSON.stringify(entry));
}
