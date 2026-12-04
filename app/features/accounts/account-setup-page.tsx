import { requestMomentContext } from "~/request-moment-context.server";
import { NumberText } from "~/number-text";
import type { ReactNode } from "react";
import { data, Form, redirect } from "react-router";
import { databaseContext } from "~/database/database.server";
import { SubmitButton } from "~/form";
import formStyles from "~/form.module.css";
import { FormPage } from "~/form-page";
import { typedText } from "~/form-text";
import { pageTitle } from "~/page-title";
import { m } from "~/paraglide/messages.js";
import { fail, failureOf, succeed } from "~/result";
import type { Result } from "~/result";
import { returnDestination } from "~/return-destination.server";
import type { Route } from "./+types/account-setup-page";
import { missingSteps, readyUser } from "./account";
import type { MissingSteps } from "./account";
import type { Role } from "./accounts.schema";
import {
  parseConsent,
  parsePersonName,
  readNewPassword,
} from "./account-fields";
import type { AccountFormFailures } from "./account-fields";
import { ConsentField, NameField } from "./account-form-fields";
import { NewPasswordFields } from "./new-password-fields";
import { updateAccount } from "./account-store.server";
import type { AccountChanges } from "./account-store.server";
import { requireSession, startSession } from "./current-session.server";

// A lecturer whom the server owner created still lacks a name and consent, while a person whose password was reset only needs a new password.
function isFirstSetup(steps: MissingSteps): boolean {
  return steps.name || steps.consent;
}

export function meta({ loaderData }: Route.MetaArgs): Route.MetaDescriptors {
  return [
    {
      title: pageTitle(
        isFirstSetup(loaderData.steps)
          ? m.accounts_first_setup_title()
          : m.accounts_new_password_title(),
      ),
    },
  ];
}

export function loader({ context, request, url }: Route.LoaderArgs): {
  steps: MissingSteps;
  role: Role;
  returnTo: string;
} {
  const session = requireSession(context, url);
  const returnTo = url.searchParams.get("returnTo");
  if (readyUser(session.account) !== undefined) {
    throw redirect(returnDestination(returnTo, request));
  }
  return {
    steps: missingSteps(session.account),
    role: session.account.role,
    returnTo: returnTo ?? "",
  };
}

export async function action({ context, request, url }: Route.ActionArgs) {
  const now = context.get(requestMomentContext);
  const session = requireSession(context, url);
  const form = await request.formData();
  const destination = returnDestination(form.get("returnTo"), request);
  if (readyUser(session.account) !== undefined) {
    return redirect(destination);
  }
  const changes = readSetupForm(form, missingSteps(session.account), now);
  if (!changes.ok) {
    return data(changes.failure, { status: 400 });
  }
  const database = context.get(databaseContext);
  await updateAccount(database, session.account.id, changes.value);
  if (changes.value.password === undefined) {
    return redirect(destination);
  }
  // A new password ended every session of the account, so the person continues in a new one.
  return redirect(destination, {
    headers: {
      "Set-Cookie": await startSession(database, request, {
        userId: session.account.id,
        now,
      }),
    },
  });
}

/** The reason that each field of the form was not accepted, and the name as the person typed it, so the form can show it again. The username is not part of this form. */
type SetupFailures = Omit<AccountFormFailures, "username" | "usernameFailure">;

/** Reads each field that the account still lacks. An agreement to the privacy notice counts from the moment of the request. */
function readSetupForm(
  form: FormData,
  steps: MissingSteps,
  now: Date,
): Result<AccountChanges, SetupFailures> {
  const name = steps.name
    ? parsePersonName(form.get("name"), m.accounts_name_label())
    : succeed(undefined);
  const password = steps.password ? readNewPassword(form) : succeed(undefined);
  const consent = steps.consent
    ? parseConsent(form.get("consent"), m.accounts_consent_label())
    : succeed(undefined);
  if (!name.ok || !password.ok || !consent.ok) {
    return fail({
      name: typedText(form.get("name")),
      nameFailure: failureOf(name),
      newPasswordFailure: failureOf(password)?.newPasswordFailure,
      repeatedPasswordFailure: failureOf(password)?.repeatedPasswordFailure,
      consentFailure: failureOf(consent),
    });
  }
  return succeed({
    ...(name.value === undefined ? {} : { name: name.value }),
    ...(password.value === undefined ? {} : { password: password.value }),
    ...(consent.value === undefined ? {} : { consentedAt: now }),
  });
}

export default function AccountSetupPage({
  loaderData,
  actionData,
}: Route.ComponentProps): ReactNode {
  const { steps, role, returnTo } = loaderData;
  const firstSetup = isFirstSetup(steps);
  return (
    <FormPage
      title={
        firstSetup
          ? m.accounts_first_setup_title()
          : m.accounts_new_password_title()
      }
    >
      <p>
        <NumberText>
          {firstSetup
            ? m.accounts_first_setup_body()
            : m.accounts_new_password_body()}
        </NumberText>
      </p>
      <Form method="post" className={formStyles["form"]}>
        <input type="hidden" name="returnTo" value={returnTo} />
        {steps.name && <NameField accountRole={role} failures={actionData} />}
        {steps.password && <NewPasswordFields failures={actionData} />}
        {steps.consent && <ConsentField failures={actionData} />}
        <SubmitButton label={m.accounts_finish_label()} />
      </Form>
    </FormPage>
  );
}
