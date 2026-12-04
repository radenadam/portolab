import { createRequestHandler } from "@react-router/express";
import type { Request, RequestHandler } from "express";
import { Router } from "express";
import { RouterContextProvider } from "react-router";
import type { ServerBuild } from "react-router";
import {
  clientAddressContext,
  parseClientNetwork,
} from "~/client-address.server";
import {
  closeDatabase,
  databaseContext,
  openDatabase,
} from "~/database/database.server";
import type { Database } from "~/database/database.server";
import {
  createPasswordLimiters,
  passwordLimitersContext,
} from "~/features/accounts/password-attempts.server";
import type { PasswordLimiters } from "~/features/accounts/password-attempts.server";
import { startSessionSweep } from "~/features/accounts/start-session-sweep.server";
import {
  createJoinLimiters,
  joinLimitersContext,
} from "~/features/classes/join-limiters.server";
import type { JoinLimiters } from "~/features/classes/join-limiters.server";
import { fixturePriceSource } from "~/features/market-data/fixture-price-source.server";
import { startPriceJob } from "~/features/market-data/price-job.server";
import { priceSourceContext } from "~/features/market-data/price-source-context.server";
import { marketMomentContext } from "~/features/market-data/market-moment-context.server";
import type { PriceSource } from "~/features/market-data/price-source.server";
import {
  trackedInstruments,
  trackedStockCodes,
} from "~/features/market-data/tracked-instruments";
import { createYahooPriceSource } from "~/features/market-data/yahoo-price-source.server";
import { checkAllOpenOrders } from "~/features/trading/check-open-orders.server";
import { missingOrderDataWarnings } from "~/features/trading/missing-order-data-warnings";
import {
  defaultEstimationSettings,
  earliestCloseDate,
} from "~/features/measures/estimation-settings";
import { wibDateOf } from "~/wib";
import type { ServiceSettings } from "./server-options.ts";
import { seedSampleClass } from "~/features/sample-class/seed-sample-class.server";
import {
  companyLogoFilesContext,
  readCompanyLogoFiles,
} from "~/features/market-data/company-logo-files.server";
import type { CompanyLogoFiles } from "~/features/market-data/company-logo-files.server";
import { parseStockCode } from "~/features/trading/order-form-fields";
import {
  companyLogoPath,
  companyLogosPrefix,
} from "~/features/market-data/company-logo-paths";

const priceSources: Record<ServiceSettings["priceSource"], () => PriceSource> =
  {
    yahoo: createYahooPriceSource,
    fixture: () => fixturePriceSource,
  };

/** Bundling the command with the server keeps the same engine available in the container without a compiler. */
export async function runSampleClass(
  settings: Pick<
    ServiceSettings,
    "databasePath" | "priceSource" | "migrationsFolder"
  >,
  clock: () => Date,
) {
  const database = openDatabase(
    settings.databasePath,
    settings.migrationsFolder,
  );
  try {
    return await seedSampleClass(
      database,
      priceSources[settings.priceSource](),
      clock,
    );
  } finally {
    closeDatabase(database);
  }
}

export interface Services {
  companyLogos: CompanyLogoFiles;
  database: Database;
  priceSource: PriceSource;
  passwordLimiters: PasswordLimiters;
  joinLimiters: JoinLimiters;
  stop: () => void;
}

/** Opens the database, starts the price job, which checks the open orders after each update of quotes and warns about a trading day of the coming weeks that lacks a record that orders or purchases need, and the sweep of ended sessions, and creates the limits on passwords and on joining classes, with the settings that the server read at startup. */
export function startServices(settings: ServiceSettings): Services {
  const database = openDatabase(
    settings.databasePath,
    settings.migrationsFolder,
  );
  const priceSource = priceSources[settings.priceSource]();
  const stopPriceJob = startPriceJob(
    {
      database,
      priceSource,
      instruments: trackedInstruments,
      // The date comes from the day the server starts, which is earlier than the measures need on every later day.
      historyStartDate: earliestCloseDate(
        defaultEstimationSettings,
        wibDateOf(new Date()),
      ),
    },
    (now) => {
      checkAllOpenOrders(database, now);
    },
    missingOrderDataWarnings,
  );
  const stopSessionSweep = startSessionSweep(database);
  return {
    ...createRequestServices(database, priceSource, () => {
      stopPriceJob();
      stopSessionSweep();
      closeDatabase(database);
    }),
    companyLogos: readCompanyLogoFiles(settings.companyLogosPath),
  };
}

/** @internal startServices reaches this setup only with jobs on the real clock, so browser tests need access without those schedules. */
export function createRequestServices(
  database: Database,
  priceSource: PriceSource,
  stop: () => void,
): Services {
  return {
    companyLogos: new Map(),
    database,
    priceSource,
    passwordLimiters: createPasswordLimiters(),
    joinLimiters: createJoinLimiters(),
    stop,
  };
}

/** A recorded market moment lets browser fixtures replay dated lists without replacing other request clocks. */
export function createApp(
  services: Services,
  marketNow?: Date,
): RequestHandler {
  const app = Router();
  app.get(companyLogoPath(":code"), (request, response) => {
    const code = parseStockCode(
      request.params["code"],
      "The company logo code",
      trackedStockCodes,
    );
    const image = code.ok ? services.companyLogos.get(code.value) : undefined;
    response.set("Cache-Control", "no-cache");
    response.set("X-Content-Type-Options", "nosniff");
    if (image === undefined) response.sendStatus(404);
    else response.type("png").send(image);
  });
  app.use(companyLogosPrefix, (_request, response) => {
    response.sendStatus(404);
  });
  // A link that a reader points at, such as a tab of a section, prefetches the code and the data of its page. Every answer for a person who is signed in tells the browser to store nothing, so the browser throws the prefetched data away, and the server answers such a prefetch at once instead of running loaders whose answer nobody reads. The code of the page still arrives before the click.
  app.use((request, response, next) => {
    if (
      request.path.endsWith(".data") &&
      request.get("Sec-Purpose")?.startsWith("prefetch") === true
    ) {
      response.set("Cache-Control", "no-store");
      response.sendStatus(204);
      return;
    }
    next();
  });
  app.use(
    createRequestHandler({
      // The virtual module types `basename` as `string | undefined`, which exactOptionalPropertyTypes rejects for ServerBuild.
      build: () =>
        import("virtual:react-router/server-build") as Promise<ServerBuild>,
      getLoadContext(request) {
        const context = new RouterContextProvider();
        context.set(companyLogoFilesContext, services.companyLogos);
        context.set(databaseContext, services.database);
        context.set(priceSourceContext, services.priceSource);
        context.set(marketMomentContext, marketNow ?? null);
        context.set(passwordLimitersContext, services.passwordLimiters);
        context.set(joinLimitersContext, services.joinLimiters);
        context.set(clientAddressContext, clientAddress(request));
        return context;
      },
    }),
  );
  return app;
}

// A proxy that forges its header gives the network of its own connection instead, which is a real address. Express knows no address only when the connection already closed, and such a request shares the limits of every other one like it.
function clientAddress(request: Request): string {
  const forwarded = parseClientNetwork(request.ip, "The address of a request");
  if (forwarded.ok) {
    return forwarded.value;
  }
  const direct = parseClientNetwork(
    request.socket.remoteAddress,
    "The address of a connection",
  );
  return direct.ok ? direct.value : "";
}
