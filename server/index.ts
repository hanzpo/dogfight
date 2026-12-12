import { createApi } from "./api";
import { createStore } from "./store";

export { exposed } from "./api";
export const store = createStore();
export const app = createApi(store, false);
