import path from 'node:path';
import { createOpenAPI } from 'fumadocs-openapi/server';

export const OPENAPI_SCHEMA_PATH = path.resolve(
  process.cwd(),
  '../scripts/openapi/swagger.json'
);

export const openapi = createOpenAPI({
  input: {
    'public-api': OPENAPI_SCHEMA_PATH,
  },
});
