const Module = require("node:module");
const originalResolveFilename = Module._resolveFilename;
const serverOnlyStub = require.resolve("./server-only/index.js");

Module._resolveFilename = function resolveFilename(request, parent, isMain, options) {
  if (request === "server-only") return serverOnlyStub;
  return originalResolveFilename.call(this, request, parent, isMain, options);
};
