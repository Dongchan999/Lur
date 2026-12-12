// Errors that go back to the caller as plain messages.
//   usage(msg)  a wrong call or input (command line exit code 2; a tool error in the server)
//   fail(msg)   a refusal or tool-level failure the model should read and act on
'use strict';
function usage(msg) { const e = new Error(msg); e.usage = true; return e; }
function fail(msg) { const e = new Error(msg); e.toolError = true; return e; }
module.exports = { usage, fail };
