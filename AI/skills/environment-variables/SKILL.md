---
name: environment-variables
description: "Use when creating a JSON Dataverse environment variable with CAP CLI, wiring environment variables into a Power Apps Code App, updating power.config.json data sources, or reading values with getEnvironmentVariable from codeapp.js."
---

# Environment Variables Guide

Use `CAP environment-variable` to create a JSON definition and current value. Keep app-side environment variable reads and parsing in `config.js`.

## Workflow

1. Read the target project's `power.config.json`, existing `dist/config/` artifacts, and app configuration. Confirm the environment with `CAP environment --info`; do not change environments silently.
2. For an existing variable, obtain its exact schema name and reuse it; do not run the create command again. For a new variable, confirm the publisher prefix, display name, JSON object value, and target environment before creating it. Do not invent names or values.
3. From a fresh local VS Code terminal in the target project folder, run `CAP environment-variable --help` and create the approved definition and current value:

  ```powershell
  CAP environment-variable --name 'SharePoint Site' --publisher-prefix 'wd' --value '{"SiteUrl":"https://contoso.sharepoint.com/sites/demo"}' --environment $environmentId
  ```

  Replace the example values with approved ones. Quote JSON as a single PowerShell argument; never put credentials or secrets in command arguments or chat. The command accepts a JSON **object**, not a string or array, and creates both a Dataverse definition and current value. It writes an inferred schema to `dist/config/<schemaName>.environmentVar.schema.json`; it does not register the two Dataverse tables in the app. Creation is not transactional: if it fails, inspect Dataverse and the artifact before retrying to avoid duplicates.
4. Check the command's exit status and reported schema name and artifact. Add the two environment-variable Dataverse data sources to `power.config.json` if missing, preserving other entries, and register both with the helper when needed.
5. Read and parse values in `config.js` before use. Use an existing hard-coded fallback only when the app's requirements allow one; do not silently mask a missing required value.

## power.config.json

Add both tables under `databaseReferences.default.cds.dataSources` without replacing other data sources. The `CAP environment-variable` creation command does not do this app-side registration.

```json
{
  "databaseReferences": {
    "default.cds": {
      "dataSources": {
        "environmentvariabledefinitions": {
          "entitySetName": "environmentvariabledefinitions",
          "logicalName": "environmentvariabledefinition",
          "isHidden": false
        },
        "environmentvariablevalues": {
          "entitySetName": "environmentvariablevalues",
          "logicalName": "environmentvariablevalue",
          "isHidden": false
        }
      }
    }
  }
}
```

Do not add a custom `environmentVariables` key to `power.config.json`.

## Helper Surface

The repo reads environment variables through `getEnvironmentVariable(...)` in `codeapp.js` / `codeapp-helper.js`.

There is no separate `environmentVar.js` helper in `dev files/`.

If the app already uses `initDataSources(...)`, add both environment-variable tables there.

```js
import { initDataSources, getEnvironmentVariable } from './codeapp.js';

function dsEntry(sPrimaryKey) {
  return { tableId: '', version: '', primaryKey: sPrimaryKey, dataSourceType: 'Dataverse', apis: {} };
}

initDataSources({
  environmentvariabledefinitions: dsEntry('environmentvariabledefinitionid'),
  environmentvariablevalues: dsEntry('environmentvariablevalueid')
});
```

If the app does not use `initDataSources(...)`, register both tables before the first `getEnvironmentVariable(...)` call.

## Value Formats
Create a single JSON object variable with `CAP environment-variable` (Dataverse type 100000003). Use the exact schema name reported by the command or supplied for an existing variable:

```js
const sSiteJson = await getEnvironmentVariable('wd_sharepointsite');
const oSite = JSON.parse(sSiteJson);
const sSiteUrl = oSite.SiteUrl;
```

## Summary Rules

- Confirm the schema name for an existing variable; for a new one confirm the name, publisher prefix, object value, and environment before running CAP CLI.
- Do not claim that the schema artifact is app registration; check both Dataverse tables are in `power.config.json` and helper registration.
- Keep the env-var tables in the same Dataverse table setup as the rest of the app.
- Import `getEnvironmentVariable(...)` from `./codeapp.js`.
- Parse Data Source values before using them.

## Common Failures

- `Data source not found ... environmentvariabledefinitions`: the two Dataverse tables are missing from `power.config.json` or the helper registration.
- `Environment variable not found: xyz`: the schema name is wrong or missing in Dataverse.
- Empty string: neither a current value nor a default value exists.
- Creation fails after the definition is created: inspect for a partial definition/current value before retrying; the command is not an upsert.