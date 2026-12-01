import * as Sentry from "@sentry/node";
import { env } from "./env.js";

export const scrubSentryEvent = (event) => {
  if (event.request) {
    if (typeof event.request.url === "string") {
      try {
        const url = new URL(event.request.url);
        url.username = "";
        url.password = "";
        url.search = "";
        url.hash = "";
        event.request.url = url.toString();
      } catch {
        delete event.request.url;
      }
    }
    delete event.request.cookies;
    delete event.request.data;
    if (event.request.headers) {
      for (const header of Object.keys(event.request.headers)) {
        if (/authorization|cookie|set-cookie/i.test(header))
          delete event.request.headers[header];
      }
    }
  }
  delete event.user;
  return event;
};

if (env.sentryDsn) {
  Sentry.init({
    dsn: env.sentryDsn,
    environment: env.appEnv,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubSentryEvent,
  });
}

export const captureServerException = (error) => {
  if (env.sentryDsn) Sentry.captureException(error);
};

export const closeSentry = () =>
  env.sentryDsn ? Sentry.close(2000) : Promise.resolve(true);
