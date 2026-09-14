#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const NHP = require("..");

function usage() {
    console.error("Usage: nhp [-j|--js|--module] <input.nhp> [output.html|output.js]");
}

function fail(nhp, error) {
    if (nhp)
        nhp.destroy();
    console.error(error.message || error);
    process.exitCode = 1;
}

let jsMode = false;
const positional = [];

for (const arg of process.argv.slice(2)) {
    if (arg === "-h" || arg === "--help") {
        usage();
        process.exit(0);
    } else if (arg === "-j" || arg === "--js" || arg === "--javascript" || arg === "-m" || arg === "--module" || arg === "--node-module") {
        jsMode = true;
    } else if (arg.startsWith("-")) {
        console.error("Unknown option: " + arg);
        usage();
        process.exitCode = 1;
        process.exit(1);
    } else {
        positional.push(arg);
    }
}

if (positional.length < 1 || positional.length > 2) {
    usage();
    process.exitCode = 1;
} else {
    const input = path.resolve(positional[0]);
    const defaultExt = jsMode ? ".js" : ".html";
    const output = path.resolve(positional[1] || input.replace(/\.nhp$/i, "") + defaultExt);
    const nhp = new NHP();

    try {
        if (jsMode) {
            nhp.genModule(input, (error, moduleSource) => {
                if (error) {
                    fail(nhp, error);
                    return;
                }
                fs.mkdir(path.dirname(output), { recursive: true }, (mkdirError) => {
                    if (mkdirError) {
                        fail(nhp, mkdirError);
                        return;
                    }
                    fs.writeFile(output, moduleSource, "utf8", (writeError) => {
                        if (writeError) {
                            fail(nhp, writeError);
                            return;
                        }
                        nhp.destroy();
                        console.log(output);
                    });
                });
            });
        } else {
            nhp.render(input, {}, (error, html) => {
                if (error) {
                    fail(nhp, error);
                    return;
                }
                fs.mkdir(path.dirname(output), { recursive: true }, (mkdirError) => {
                    if (mkdirError) {
                        fail(nhp, mkdirError);
                        return;
                    }
                    fs.writeFile(output, html, "utf8", (writeError) => {
                        if (writeError) {
                            fail(nhp, writeError);
                            return;
                        }
                        nhp.destroy();
                        console.log(output);
                    });
                });
            });
        }
    } catch (error) {
        fail(nhp, error);
    }
}