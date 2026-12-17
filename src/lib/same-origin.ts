/**
 * Whether the browser says the request was not made by a page of this site. Any other site can make its visitors'
 * browsers send a CORS "simple" request (a text/plain body, no preflight) to a public route, so a route that costs money
 * refuses it. A request without `Sec-Fetch-Site` (an old browser, a script, the tests) is let through.
 */
export function isNotSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin";
}
