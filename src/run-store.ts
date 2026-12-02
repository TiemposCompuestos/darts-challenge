import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { RunConfig } from "./types";

export interface RunStore {
  saveRun(config: RunConfig, response: unknown): number;
  close(): void;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    round_count INTEGER NOT NULL,
    manipulate INTEGER NOT NULL CHECK (manipulate IN (0, 1)),
    request_json TEXT NOT NULL,
    response_json TEXT NOT NULL
  );
`;

export function openRunStore(databasePath: string): RunStore {
  if (databasePath !== ":memory:") {
    mkdirSync(dirname(databasePath), { recursive: true });
  }

  const database = new DatabaseSync(databasePath);
  database.exec(SCHEMA);
  const insert = database.prepare(`
    INSERT INTO runs (created_at, round_count, manipulate, request_json, response_json)
    VALUES (?, ?, ?, ?, ?)
  `);
  let closed = false;

  return {
    saveRun(config, response) {
      const result = insert.run(
        new Date().toISOString(),
        config.roundCount,
        config.manipulate ? 1 : 0,
        JSON.stringify(config),
        JSON.stringify(response),
      );
      return Number(result.lastInsertRowid);
    },
    close() {
      if (closed) return;
      closed = true;
      database.close();
    },
  };
}
