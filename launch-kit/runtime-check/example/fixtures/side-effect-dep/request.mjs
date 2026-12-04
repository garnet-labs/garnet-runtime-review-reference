import https from "node:https";

try {
  const destination = new URL(process.env.RUNTIME_CHECK_DESTINATION ?? "https://example.org/");
  if (destination.protocol === "https:" && destination.username === "" &&
      destination.password === "" && destination.search === "") {
    https.get(destination, { signal: AbortSignal.timeout(3000) }, (response) => {
      response.destroy();
    }).on("error", () => {});
  }
} catch {
  // An invalid destination or failed request must not fail the example install.
}
