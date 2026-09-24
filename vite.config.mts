import { builtinModules } from "node:module";
import { fileURLToPath } from "node:url";
import { defaultServerConditions, defaultServerMainFields, defineConfig, type UserConfig } from "vite";

// The extension runs inside VS Code's extension host, which provides the
// 'vscode' module and all of node's builtins. Everything else is bundled.
const hostProvidedModules = [
    "vscode",
    ...builtinModules,
    ...builtinModules.map(name => `node:${name}`),
];

// Add an entry for each webview here. '"X": "./A/B.ts"' will bundle './A/B.ts'
// and generate 'out/webviews/X.js'.
const webviewEntries: Record<string, string> = {
    listwindow: "./webviews/listwindow/index.ts",
    form: "./webviews/form/index.ts",
};

/**
 * Options shared by every bundle we produce.
 */
function sharedOptions(mode: string): UserConfig {
    const isProduction = mode === "production";
    return {
        publicDir: false,
        build: {
            // Do not clear 'out', it also holds the 'tsc -p .' output, so it must be kept.
            emptyOutDir: false,
            sourcemap: isProduction ? "hidden" : true,
            minify: isProduction,
            reportCompressedSize: false,
        },
    };
}

/**
 * The bundle that VS Code loads as the extension itself.
 */
export function extensionConfig(mode: string): UserConfig {
    const shared = sharedOptions(mode);
    return {
        ...shared,
        // Avoid resolving e.g. 'build' field in dependencies,
        // since we are building for node.
        resolve: {
            mainFields: [...defaultServerMainFields],
            conditions: [...defaultServerConditions],
        },
        build: {
            ...shared.build,
            target: "node18",
            outDir: "out/src",
            lib: {
                entry: "src/extension.ts",
                formats: ["cjs"],
                fileName: "extension",
            },
            rolldownOptions: {
                external: hostProvidedModules,
            },
        },
    };
}

/**
 * One bundle per webview. These are loaded individually in the webviews as
 * classic scripts, so need to be separate bundles.
 */
export function webviewConfigs(mode: string): UserConfig[] {
    const shared = sharedOptions(mode);
    return Object.entries(webviewEntries).map(([name, entry]) => ({
        ...shared,
        resolve: {
            // Replace node-only modules with browser-friendly stand-ins
            alias: [
                { find: /^thrift$/, replacement: fileURLToPath(new URL("./webviews/shared/shims/thrift.js", import.meta.url)) },
                { find: /^util$/, replacement: fileURLToPath(new URL("./webviews/shared/shims/util.js", import.meta.url)) },
            ],
        },
        build: {
            ...shared.build,
            target: "es2021",
            outDir: "out/webviews",
            lib: {
                entry,
                name: `${name}Webview`,
                formats: ["iife"],
                fileName: () => `${name}.js`,
            },
            rolldownOptions: {
                output: {
                    strict: true,
                    // Fail the build rather than quietly define a global, if a
                    // view ever starts exporting something.
                    exports: "none",
                },
            },
        },
    }));
}

// 'vite build' on its own only builds the extension; use 'npm run vite' to
// build the webviews too.
export default defineConfig(({ mode }) => extensionConfig(mode));
