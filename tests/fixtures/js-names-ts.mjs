// Lets Node run the sources of `src/` directly: they import each other as `./name.js`, the name of the built file.
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const inProject = context.parentURL && !context.parentURL.includes("/node_modules/");
    return nextResolve(
      inProject && /^\.{1,2}\//.test(specifier) ? specifier.replace(/\.js$/, ".ts") : specifier,
      context,
    );
  },
});
