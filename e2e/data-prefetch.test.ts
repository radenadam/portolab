import { expect, test } from "@playwright/test";

test("returns no cacheable data for a prefetch and serves the same loader for navigation", async ({
  request,
}) => {
  const address = "/sign-in.data?returnTo=%2Fcalendar";
  for (const purpose of ["prefetch", "prefetch;prerender"]) {
    const prefetch = await request.get(address, {
      headers: { "Sec-Purpose": purpose },
    });
    expect(prefetch.status()).toBe(204);
    expect(prefetch.headers()["cache-control"]).toBe("no-store");
    expect(await prefetch.text()).toBe("");
  }
  const navigation = await request.get(address);
  expect(navigation.status()).toBe(200);
  expect(await navigation.text()).toContain("/calendar");
  const document = await request.get("/sign-in?returnTo=%2Fother.data", {
    headers: { "Sec-Purpose": "prefetch" },
  });
  expect(document.status()).toBe(200);
  expect(document.headers()["content-type"]).toContain("text/html");
});
