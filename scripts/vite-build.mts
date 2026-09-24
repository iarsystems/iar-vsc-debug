// Builds every bundle described by vite.config.mts in a single vite process.
// Accepts the '--mode' and '--watch' flags of 'vite build'.
import { parseArgs } from "node:util";
import { build } from "vite";
import { extensionConfig, webviewConfigs } from "../vite.config.mts";

const { values } = parseArgs({
    options: {
        mode: { type: "string", default: "production" },
        watch: { type: "boolean", default: false },
    },
});

const configs = [extensionConfig(values.mode), ...webviewConfigs(values.mode)];

for (const config of configs) {
    await build({
        ...config,
        // The configs are passed in directly, so vite shouldn't load the file
        // too (it would build the extension over and over).
        configFile: false,
        mode: values.mode,
        build: { ...config.build, watch: values.watch ? {} : null },
    });
}
