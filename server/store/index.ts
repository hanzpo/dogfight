import { SqliteStore } from "./sqlite";

export * from "./types";
export { SqliteStore };

export function createStore(): SqliteStore {
  return new SqliteStore();
}
