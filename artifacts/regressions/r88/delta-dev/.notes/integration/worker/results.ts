import { createApi } from "../server/api";
import { SqlStore, type Database } from "../server/store/sql";

// One writer orders updates to the shared Elo ladder. Match simulation and
// WebSocket traffic stay in the independent room and matchmaking objects.
export class ResultsObject {
  private readonly api: ReturnType<typeof createApi>;

  constructor(state: DurableObjectState) {
    const storage = state.storage;
    const { sql } = storage;
    const db: Database = {
      exec: (query) => { sql.exec(query); },
      prepare: (query) => ({
        run: (...args) => { sql.exec(query, ...args); },
        get: (...args) => sql.exec(query, ...args).toArray()[0],
        all: (...args) => sql.exec(query, ...args).toArray(),
      }),
      atomic: (operation) => storage.transactionSync(operation),
      close: () => {},
    };
    this.api = createApi(new SqlStore(db), true);
  }

  fetch(request: Request) {
    return this.api.fetch(request);
  }
}
