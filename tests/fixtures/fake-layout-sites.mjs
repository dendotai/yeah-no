// @ts-nocheck: it replaces `fetch` with the one call the script makes.
// Stands in for the sites of the layout files: a request gets the file of the same name in FAKE_LAYOUT_SITES, or a 404.
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

globalThis.fetch = async (url) => {
  const file = join(process.env.FAKE_LAYOUT_SITES, basename(url));
  return existsSync(file)
    ? new Response(readFileSync(file, "utf8"))
    : new Response("", { status: 404 });
};
