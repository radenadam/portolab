# Browser tests

- Tests of signup and joining use the real forms and the running server's limits. This includes their validation, refusals, and behavior before JavaScript loads. Never raise, disable, or reset a limit to make a test pass.
- A test of another flow that only needs an existing student uses `signInAsTestStudent` or a setup helper built on it. Do not register students through `joinAsNewStudent` or `submitAccountForm` for setup.
- A control that works before JavaScript loads and gains client behavior has a browser test of that transition. The test holds the client scripts with `holdClientScripts`, which fails on an error of the page, such as React rejecting the markup of the server, uses the native control, releases the scripts, waits for the client behavior to start, and checks that the reader's state is kept. Tests with JavaScript enabled or disabled alone do not cover this transition.
- A client navigation can change the address before the destination renders. Scope the next interaction to the destination, or wait for the new state of a control or frame that both screens share. For example, wait until the frame shows the destination class before reading class data from it.
- Browser tests share the market data of one server, so a test never changes it. A new market fixture goes in `global-setup.ts` with every expectation that it changes, or a test that needs to change market data uses a server of its own.
- A server that replays recorded market data takes an explicit request moment from the fixture. Use the same moment for dated setup and expectations. A test of another market date gives its isolated server that date and uses the normal service startup. Wait for the initial quote update before storing any quote it would replace.

- A test of a return link leaves from the state that holds the link, then follows the return and checks that the same control is visible and in view. It also covers the flow before JavaScript loads when the flow works there.
