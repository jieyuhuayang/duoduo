#!/usr/bin/env node
// Stands in for `tailcat`: no tunnel, no network. Prints the address line the
// daemon waits for and stays up until it is stopped.
const fs = require("node:fs"), path = require("node:path"), a = process.argv.slice(2);
if (a[0] === "version") { console.log("v0.8.0"); process.exit(0); }
fs.appendFileSync(path.join(__dirname, "../tailcat.log"), JSON.stringify({ argv: a, env: Object.keys(process.env).filter(k => k !== "__CF_USER_TEXT_ENCODING").sort(), pid: process.pid }) + "\n");
console.log(JSON.stringify({ listenAddr: "tcSCENARIO" })); setInterval(() => {}, 1000);
