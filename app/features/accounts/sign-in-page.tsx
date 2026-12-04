import { requestMomentContext } from "~/request-moment-context.server";
import type { ReactNode } from "react";
import { data, Form, Link, redirect } from "react-router";
import { clientAddressContext } from "~/client-address.server";
import { databaseContext } from "~/database/database.server";
import { FormFailure, SubmitButton, TextField } from "~/form";
import formStyles from "~/form.module.css";
import { FormPage } from "~/form-page";
import { parseFilledText, typedText } from "~/form-text";
import { pageTitle } from "~/page-title";
import { failureOf } from "~/result";
import { m } from "~/paraglide/messages.js";
import { returnDestination } from "~/return-destination.server";
import type { Route } from "./+types/sign-in-page";
import { readyUser } from "./account";
import {
  currentSessionContext,
  isSignedIn,
  startSession,
} from "./current-session.server";
import { pathReturningTo } from "./path-returning-to";
import { passwordLimitersContext, signIn } from "./password-attempts.server";
import { explainPasswordFailure } from "./explain-password-failure.server";
import { deleteSession } from "./session-store.server";

export function meta(): Route.MetaDescriptors {
  return [{ title: pageTitle(m.accounts_sign_in_title()) }];
}

export function loader({ context, request, url }: Route.LoaderArgs): {
  returnTo: string;
} {
  const returnTo = url.searchParams.get("returnTo");
  if (isSignedIn(context)) {
    throw redirect(returnDestination(returnTo, request));
  }
  // A person who came to sign in without a page to return to goes to the home page, which opens the workspace of a class, as decision 0030 sets.
  return { returnTo: returnTo ?? "/" };
}

export async function action({ context, request }: Route.ActionArgs) {
  const now = context.get(requestMomentContext);
  const form = await request.formData();
  const username = parseFilledText(
    form.get("username"),
    m.accounts_username_label(),
  );
  const password = parseFilledText(
    form.get("password"),
    m.accounts_password_label(),
  );
  if (!username.ok || !password.ok) {
    return data(
      {
        username: typedText(form.get("username")),
        usernameFailure: failureOf(username),
        passwordFailure: failureOf(password),
        failure: undefined,
      },
      { status: 400 },
    );
  }
  const database = context.get(databaseContext);
  const signedIn = await signIn(
    database,
    context.get(passwordLimitersContext),
    {
      username: username.value,
      password: password.value,
      address: context.get(clientAddressContext),
      now,
    },
  );
  if (!signedIn.ok) {
    const { text, status } = explainPasswordFailure(
      signedIn.failure,
      // The error quotes the username as the field shows it, although the limit counts it in lowercase.
      username.value.trim(),
      m.accounts_wrong_credentials_error,
    );
    return data(
      {
        username: username.value,
        usernameFailure: undefined,
        passwordFailure: undefined,
        failure: text,
      },
      { status },
    );
  }
  // A session that the device still holds ends here, so it never stays behind for the next person on a shared computer.
  const previousSession = context.get(currentSessionContext);
  if (previousSession !== undefined) {
    deleteSession(database, previousSession.id);
  }
  const destination = returnDestination(form.get("returnTo"), request);
  return redirect(
    readyUser(signedIn.value) === undefined
      ? pathReturningTo("/account/setup", destination)
      : destination,
    {
      headers: {
        "Set-Cookie": await startSession(database, request, {
          userId: signedIn.value.id,
          now,
        }),
      },
    },
  );
}

export default function SignInPage({
  loaderData,
  actionData,
}: Route.ComponentProps): ReactNode {
  return (
    <FormPage title={m.accounts_sign_in_title()}>
      <Form method="post" className={formStyles["form"]}>
        <input type="hidden" name="returnTo" value={loaderData.returnTo} />
        {actionData?.failure !== undefined && (
          <FormFailure text={actionData.failure} />
        )}
        <TextField
          name="username"
          label={m.accounts_username_label()}
          type="text"
          autoComplete="username"
          defaultValue={actionData?.username}
          failure={actionData?.usernameFailure}
        />
        <TextField
          name="password"
          label={m.accounts_password_label()}
          type="password"
          autoComplete="current-password"
          failure={actionData?.passwordFailure}
        />
        <SubmitButton label={m.accounts_sign_in_label()} />
      </Form>
      <p className={formStyles["hint"]}>
        {m.accounts_forgot_password_notice()}
      </p>
      <Link to="/join" className={formStyles["link"]}>
        {m.accounts_join_link()}
      </Link>
    </FormPage>
  );
}
