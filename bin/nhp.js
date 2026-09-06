#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const NHP = require("..");

function usage() {
    console.error("Usage: nhp <input.nhp> [output.html]");
}

function fail(nhp, error) {
    nhp.destroy();
    console.error(error.message || error);
    process.exitCode = 1;
}

const arguments_ = process.argv.slice(2);
if (arguments_[0] === "--help" || arguments_[0] === "-h") {
    usage();
} else if (arguments_.length < 1 || arguments_.length > 2) {
    usage();
    process.exitCode = 1;
} else {
    const input = path.resolve(arguments_[0]);
    const output = path.resolve(arguments_[1] || input.replace(/\.nhp$/i, ".html"));
    const nhp = new NHP();

    try {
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
    } catch (error) {
        fail(nhp, error);
    }
}