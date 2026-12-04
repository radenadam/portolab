import { createContext } from "react-router";

/** One moment for the middleware, actions, and loaders of a request. */
export const requestMomentContext = createContext<Date>();
