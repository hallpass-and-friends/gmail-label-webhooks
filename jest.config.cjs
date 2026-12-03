module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/test"],
  // Tests get Node and Jest types; Apps Script source (root tsconfig) never sees Node APIs.
  transform: { "^.+\\.ts$": ["ts-jest", { tsconfig: "<rootDir>/test/tsconfig.json" }] },
};
