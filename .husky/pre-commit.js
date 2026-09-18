/// -----------------------------
// This hook forces the source for the "iar-vsc-common" dependency to point to the public repository on IAR System's github.
// During development it's practical to use other sources for this dependency (i.e. a local clone); this hook should
// prevent accidental commits of such changes.
//
// This hook also forces all source files to have the MPLv2 license header at the start of the file.
/// -----------------------------

const { spawnSync } = require("child_process");
const { readFileSync } = require("fs");
const { exit } = require("process");
var proc = require('child_process');

function runAndGetStdout(command, callback) {
    proc.exec(command, function(error, stdout, stderr) {
        callback(stdout);
    });
};

function getSourceFromPackageJson(package, name) {
    const parsed = JSON.parse(package);
    return parsed["dependencies"]?.[name] ?? parsed["devDependencies"]?.[name];
}

function getSourceFromPackageLockJson(packageLock, name) {
    const packages = JSON.parse(packageLock)["packages"]?.[""];
    return packages?.["dependencies"]?.[name] ?? packages?.["devDependencies"]?.[name];
}

const MPLv2_header = `/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */`

runAndGetStdout("git diff --cached --name-only --diff-filter=ACMR", function(changedFiles) {
    const packagesToCheck = [
        ["iar-vsc-common", "git@github\\.com:IARSystems/iar-vsc-common\\.git#[\\da-fA-F]{40}"],
        ["iar-vsc-common-testutils", "git@github\\.com:IARSystems/iar-vsc-common-testutils\\.git#[\\da-fA-F]{40}"],
    ]

    let checkLockFileUpToDate = false;

    if (changedFiles.includes("package.json")) {
        checkLockFileUpToDate = true;
        runAndGetStdout("git --no-pager show :package.json", function(package) {
            for (const [name, regex] of packagesToCheck) {
                const source = getSourceFromPackageJson(package, name);
                if (source && !new RegExp(regex).test(source)) {
                    console.log(`package.json: The source for the dependency '${name}' is not allowed: '${source}'.`);
                    console.log(`    It must match '${regex}'.`);
                    console.log("    Using other values will break the build.");
                    exit(1);
                }
            }
        });
    }

    if (changedFiles.includes("package-lock.json")) {
        checkLockFileUpToDate = true;
        runAndGetStdout("git --no-pager show :package-lock.json", function(package_lock) {
            for (const [name, regex] of packagesToCheck) {
                const source = getSourceFromPackageLockJson(package_lock, name);
                if (!new RegExp(regex).test(source)) {
                    console.log(`package-lock.json: The source for the dependency '${name}' is not allowed: '${source}'.`);
                    console.log(`    It must match '${regex}'.`);
                    console.log("    Using other values will break the build.");
                    exit(1);
                }
            }
        });
    }

    if (checkLockFileUpToDate) {
        runAndGetStdout("git --no-pager show :package.json", function(package) {
            runAndGetStdout("git --no-pager show :package-lock.json", function(package_lock) {
                for (const [name, _] of packagesToCheck) {
                    const packageSource = getSourceFromPackageJson(package, name);
                    const packageLockSource = getSourceFromPackageLockJson(package_lock, name);
                    if (packageSource != packageLockSource) {
                        console.log(`package.json and package-lock.json do not match for '${name}':`);
                        console.log(`    package.json:      ${packageSource}`);
                        console.log(`    package-lock.json: ${packageLockSource}`);
                        console.log("Run `npm install` and add the up-to-date package-lock.json file.")
                        exit(1);
                    }
                }
            });
        });
    }

    const filesArray = changedFiles.trim().split("\n");
    // Check that all typescript files have the mpl preamble
    const res = filesArray.filter(file => file.endsWith(".ts") && !file.endsWith(".d.ts")).map(file => {
        const contents = readFileSync(file).toString().replace(/\r\n/g, "\n");
        if (!contents.startsWith(MPLv2_header)) {
            console.log("Missing or malformed MPLv2 license header in file: " + file);
            return false;
        }
        return true;
    });
    if (!res.every(v => v)) {
        exit(1);
    }
});
