// SHIM (not upstream code).
//
// @drawdb/node-sql-parser is CommonJS, and Node ESM cannot import its named
// `Parser` export (Vite can, which is why upstream gets away with it). The
// vendor sync points that import here instead.
import pkg from "@drawdb/node-sql-parser";

export const { Parser } = pkg;
