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
import {
  runQuoteUpdate,
  startPriceJob,
} from "~/features/market-data/price-job.server";
import { priceRequestSignal } from "~/features/market-data/price-request-pacing.server";
import { priceSourceContext } from "~/features/market-data/price-source-context.server";
import { requestMomentContext } from "~/request-moment-context.server";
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
  recordedAt: Date | undefined;
  passwordLimiters: PasswordLimiters;
  joinLimiters: JoinLimiters;
  stop: () => void;
}

/** Opens the database and prepares request services. The live server starts the price job, including checks of open orders and warnings about missing market rules, and sweeps expired sessions. A recording has stored closes and needs only the initial quote update. */
export async function startServices(
  settings: ServiceSettings,
): Promise<Services> {
  const { recordedAt } = settings;
  const database = openDatabase(
    settings.databasePath,
    settings.migrationsFolder,
  );
  const priceSource = priceSources[settings.priceSource]();
  const priceSettings = {
    database,
    priceSource,
    instruments: trackedInstruments,
    // The date comes from the day the server starts, which is earlier than the measures need on every later day.
    historyStartDate: earliestCloseDate(
      defaultEstimationSettings,
      wibDateOf(recordedAt ?? new Date()),
    ),
  };
  const stopJobs: (() => void)[] = [];
  const stop = () => {
    for (const stopJob of stopJobs) stopJob();
    closeDatabase(database);
  };
  try {
    const companyLogos = readCompanyLogoFiles(settings.companyLogosPath);
    if (recordedAt === undefined) {
      stopJobs.push(
        startPriceJob(
          priceSettings,
          (now) => {
            checkAllOpenOrders(database, now);
          },
          missingOrderDataWarnings,
        ),
      );
      stopJobs.push(startSessionSweep(database));
    } else {
      // The database already holds the recorded closes. A scheduled job would change the state shared by browser tests.
      await runQuoteUpdate(priceSettings, recordedAt, priceRequestSignal());
    }
    return {
      ...createRequestServices(database, priceSource, { stop, recordedAt }),
      companyLogos,
    };
  } catch (error) {
    stop();
    throw error;
  }
}

/** @internal The isolated market server already has its database and quotes, so it needs access without opening the database or running a price update. */
export function createRequestServices(
  database: Database,
  priceSource: PriceSource,
  { stop, recordedAt }: Pick<Services, "stop" | "recordedAt">,
): Services {
  return {
    companyLogos: new Map(),
    database,
    priceSource,
    recordedAt,
    passwordLimiters: createPasswordLimiters(),
    joinLimiters: createJoinLimiters(),
    stop,
  };
}

export function createApp(services: Services): RequestHandler {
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
        context.set(requestMomentContext, services.recordedAt ?? new Date());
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
