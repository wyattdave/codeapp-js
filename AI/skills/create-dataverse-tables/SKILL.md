---
name: create-dataverse-tables
description: "Use when creating Dataverse tables, columns, choices, file columns, or lookup relationships for CAP - Code Apps; implementing a database schema from markdown or an ER diagram; adding existing Dataverse schemas to a CAP app; or recovering from partial CAP table-creation failures. Uses CAP authentication and the codeapp-js-cli table API, not Code App Plus or handwritten Web API clients."
argument-hint: "Describe the tables to create or provide a database requirements file."
user-invocable: true
---

# CAP - Code Apps: Dataverse Tables

Create, publish, register, and verify Dataverse tables using **CAP - Code Apps** (`powerdevbox.codeappjsext`). This is not the Code App Plus extension (`powerdevbox.codeappjsplus`).

Verified against CAP extension **2.1.4** and its bundled **codeapp-js-cli 1.2.1**. Discover installed paths and check capabilities each time; do not hard-code a developer's home directory, extension version, environment, or publisher prefix.

## Boundaries

- This is a schema workflow, not an app-scaffolding or UI-design workflow. Do not run CAP setup, deploy an app, install a framework, add sample records, or change security roles unless requested.
- Use CAP's existing authenticated library. Do not require Azure CLI or PAC authentication, extract tokens, create a custom MSAL client, or write a replacement Dataverse HTTP client.
- Do not modify installed extension files or the app's prebuilt helper library.
- Read workspace requirements, configuration, existing schema artifacts, and the decision log before changing anything. Do not overwrite existing definitions or generated artifacts without inspecting them.
- Confirm the target environment and schema before live mutations, especially production. Prior approval is sufficient only for the same target and scope.
- Creation is **not transactional**. A failed call can leave a table or some columns created. Never promise rollback or delete/recreate as an automatic recovery strategy.

## 1. Discover CAP and verify the environment

Read the workspace's root power.config.json. Use its environmentId and region; never substitute a remembered environment.

Discover the installed **CAP - Code Apps** extension through available extension information or `code --locate-extension powerdevbox.codeappjsext`. Inspect its package manifest and CLI dependency. Also inspect any `cap` command on PATH before trusting it.

**Version trap:** on a machine with several extension versions, `code --locate-extension` and PATH may point to an older installation. Compare actual manifests and available APIs. Do not select a version by lexicographic folder sorting. If using another installed version, identify it explicitly; do not imply it is the active extension host.

Within the chosen extension root, locate:

- node_modules/codeapp-js-cli/package.json: installed CLI version, Node engine requirement, and bin/main entries.
- node_modules/codeapp-js-cli/bin/cap.js: CLI entry point.
- node_modules/codeapp-js-cli/lib/cap-core.js: API entry point exporting createDataverseTable.

If these paths differ, resolve the package from the extension root using Node module resolution rather than guessing. The verified CLI requires Node 22 or newer. Missing capability is a tooling issue; do not silently install or upgrade packages.

Set `$capCli` and `$capCore` to the discovered absolute entry paths. In PowerShell, verify without mutating Dataverse:

```powershell
node $capCli table --help
node $capCli environment --info
node -e "const cap = require(process.argv[1]); if (typeof cap.createDataverseTable !== 'function') throw new Error('CAP table API unavailable'); console.log('CAP table API available');" $capCore
```

Run from the workspace root. Check the CLI's INIT_CWD handling if it resolves a different workspace. The Node API's explicit cwd avoids that CLI ambiguity.

Record environment ID, display name, Dataverse URL, and production/sandbox classification. Check the result matches configuration. If authentication is missing, use CAP's Authenticate workflow or `node $capCli auth`. The user completes browser sign-in; never request passwords, tokens, or MFA codes in chat. Do not switch accounts or environments silently.

## 2. Resolve the schema and obtain approval

Extract all tables, columns, primary names, data types, lookups, and choice labels from the user's requirements. Check workspace artifacts for existing logical names before proposing new tables. Reuse existing tables only after checking their purpose and schema; similar display names are not proof of equivalence.

Ask only about unresolved decisions:

- Publisher prefix: use a confirmed project publisher or ask. CAP's `new` default is not evidence of the user's intended publisher. A prefix does not create a publisher or place tables in a solution.
- Missing choice options: ask for real labels or explicit approval of a temporary placeholder. Never invent financial categories or approval states.
- Ambiguous relationships, ownership, primary names, amount precision, or requiredness when these affect the design.
- Production target and schema approval if not already confirmed.

Present a compact table/relationship plan and creation order. Persist approved definitions and a TODO checklist under dist/config, keeping the log concise. Record artifact changes and business rows added/deleted; table creation alone adds no business rows.

### Mapping rules

| Requirement | CAP type / property | Notes |
|---|---|---|
| Identifier with leading zeros | text | Do not assume a numeric type. |
| Email address | email | String with Email format, not a user lookup. |
| Long description | multilineText | Set maxLength explicitly. |
| Exact numeric amount | decimal | Discuss currency if transaction-currency behavior is needed. |
| Currency amount | currency | Dataverse Money semantics; not interchangeable with float. |
| Explicit floating-point amount | float | Double metadata; preserve an explicit user requirement. |
| Single / multiple options | choice / choices | Supply approved options and stable integer values. |
| Receipt or attachment | file | Native File column; maxSizeInKB defaults to 32768. |
| Reference to another table | lookup | targetEntity is the singular logical name. |
| Business process status | choice | Do not overwrite Dataverse statecode/statuscode. |

Other verified CAP types: autonumber, phone, url, ticker, timezone, language, richText, wholeNumber, bigInt, yesNo, dateTime, dateOnly, image. Check the installed implementation for exact metadata behavior and supported options.

Each table has a primary name column in addition to its generated GUID primary key. Use primaryNameSchemaName and primaryNameDisplayName to reuse a requested name field; do not duplicate it in fields. The verified implementation always creates the primary name as text with RequiredLevel None. Autonumber is supported for additional fields, not as a primary-name setting through this API.

Use explicit SchemaNames with an approved prefix and alphanumeric suffix, such as example_Department. Logical names are lowercase. Use an explicit globally unique relationshipSchemaName for each lookup; CAP's generated default may collide when several tables use similarly named lookups.

Ownership defaults to UserOwned (user/team ownership); OrganizationOwned is also supported. Choose intentionally. This API does not configure business-unit security, field security, access teams, or role privileges.

Build dependencies from lookup targets. Create parent/reference tables before children. For circular references, create both tables without the cyclic lookup fields, then add those fields through a second additive pass. Do not parallelize dependent mutations.

## 3. Save approved CAP definitions

Use dist/config/dataverse-tables.json as a reproducible plan. The envelope below is a **workspace convention**, not a CAP CLI input format. Replace the example prefix and environment with approved values before execution.

```json
{
  "environmentId": "<confirmed-environment-id>",
  "tables": [
    {
      "publisherPrefix": "example",
      "schemaName": "example_Department",
      "displayName": "Department",
      "displayCollectionName": "Departments",
      "ownershipType": "UserOwned",
      "primaryNameSchemaName": "example_DepartmentName",
      "primaryNameDisplayName": "Department Name",
      "primaryNameMaxLength": 200,
      "fields": [
        { "schemaName": "example_Code", "displayName": "Code", "type": "text", "maxLength": 50 }
      ]
    },
    {
      "publisherPrefix": "example",
      "schemaName": "example_Request",
      "displayName": "Request",
      "displayCollectionName": "Requests",
      "ownershipType": "UserOwned",
      "primaryNameSchemaName": "example_RequestName",
      "primaryNameDisplayName": "Request Name",
      "fields": [
        { "schemaName": "example_Department", "displayName": "Department", "type": "lookup", "targetEntity": "example_department", "relationshipSchemaName": "example_Department_Requests" },
        { "schemaName": "example_RequesterEmail", "displayName": "Requester Email", "type": "email", "maxLength": 320 },
        { "schemaName": "example_Description", "displayName": "Description", "type": "multilineText", "maxLength": 2000 },
        { "schemaName": "example_Amount", "displayName": "Amount", "type": "decimal", "precision": 2 },
        { "schemaName": "example_Status", "displayName": "Status", "type": "choice", "options": [{ "value": 100000000, "label": "Open" }, { "value": 100000001, "label": "Closed" }] },
        { "schemaName": "example_Document", "displayName": "Document", "type": "file", "maxSizeInKB": 32768 }
      ]
    }
  ]
}
```

Supported common field properties include schemaName, displayName, description, and requiredLevel (`None`, `Recommended`, or `ApplicationRequired`). RequiredLevel is metadata, not a substitute for server-side business validation. Type-specific properties include maxLength, precision, minValue, maxValue, autoNumberFormat, behavior, options, targetEntity, relationshipSchemaName, and maxSizeInKB; inspect the builder before assuming an option is implemented.

Choices accept `Open|Closed` or objects with label/value. CAP starts implicit values at 100000000. Use explicit integers for reproducible mappings. Array objects avoid delimiter problems in labels. The verified builder creates local option sets and English (1033) labels; it does not provision global choices or multilingual labels.

## 4. Create and publish using CAP

### Preferred for agents: exported Node API

Use `createDataverseTable(definition, { cwd, environment, publish })` from the resolved CAP core module. This is the same table-creation implementation used by CAP, without terminal prompts. It handles CAP authentication and Dataverse metadata requests; do not replace it with handwritten HTTP.

Execute **one table at a time**, in dependency order. The following selects index 0; change the index for each approved table. Keep the code fixed and load user-controlled definitions as JSON rather than interpolating them into shell code.

```powershell
node -e "const cap = require(process.argv[1]); const spec = require('./dist/config/dataverse-tables.json'); cap.createDataverseTable(spec.tables[0], {cwd: process.cwd(), environment: spec.environmentId, publish: true}).then(result => console.log(JSON.stringify(result, null, 2))).catch(error => {console.error(error.message); process.exitCode = 1;});" $capCore
```

Check the exit code and result before proceeding. Record tableLogicalName, tableSchemaName, primaryNameAttribute, environmentUrl, createdFields, skippedFields, reusedExistingTable, and published.

**Idempotence is additive only:** CAP queries exact schema/logical names, creates missing tables, skips existing columns by logical name, adds missing columns, and publishes by default. It does not compare or update existing column types, option labels/values, requiredness, precision, relationship targets, or table settings. A skipped field is not proof that the deployed definition matches the plan. Never use repeat creation as a schema migration tool.

### Manual alternative: extension or CLI

- Extension command `codeappjsext.table`: **CodeAppJS: Add Dataverse Table**.
- CLI `CAP table` creates tables and columns; use `table --help` for the installed syntax.
- Verified flags: --display-name, --schema-name, --publisher-prefix, --plural-name, --primary-name, --primary-display-name, --ownership, --description, repeated --field, --environment, --no-publish.
- Field specs: `Code:text:maxLength=50`, `Status:choice:Open|Closed`, `Department:lookup:example_department`.
- The verified CLI may still ask “Add a column?” when stdin/stdout are terminals, even when flags are supplied. Prefer the Node API for unattended agent execution. Do not invent a --non-interactive, --json, --file, or dry-run flag for CAP table.
- If using the interactive workflow, answer one prompt at a time; do not pre-send a batch of answers.

## 5. Register schemas without losing source files

**Creation and registration are different operations.** `CAP table` / createDataverseTable creates metadata. `CAP dataverse <logical-name>` registers an existing table, updates the app's databaseReferences, and downloads its schema; it does not create the table.

**Destructive cleanup warning:** in the verified CLI, CAP dataverse recursively removes the entire src and .power directories after generation, not just newly generated files. Inspect the workspace and installed finalizeDataverseArtifacts implementation first. Do not run it against valuable source/configuration directories, including untracked work, without explicit approval or an isolated approach.

If those directories contain user work, use a fresh disposable CAP workspace outside the source tree, with a minimal approved environment configuration. Run schema export there, inspect outputs, then merge only the needed databaseReferences and schema artifacts into the real project using file edits. Preserve unrelated configuration. Do not delete the original directories or treat a backup as automatic permission for destruction.

Once the workspace is safe for registration, run for each successfully published table:

```powershell
node $capCli dataverse example_department --environment $environmentId
```

Set `$environmentId` from the confirmed plan. The extension equivalent is `codeappjsext.connections`: **CodeAppJS: Add Dataverse Schema**.

In the verified release, schema JSON is moved to dist/config and data sources are added beneath databaseReferences.default.cds.dataSources in power.config.json. Read the actual outputs; filenames and friendly data-source keys derive from table labels and may differ from logical names. Report collisions rather than overwriting another table's artifact.

Use the returned entitySetName for app CRUD, not the friendly config key or a guessed plural. Keep logicalName singular and primary key GUID metadata intact. Do not generate an app or add runtime registration code unless the request includes app wiring.

## 6. Verify and report

- Read every generated schema and confirm table logical name, entity set, primary ID, and primary name.
- Compare every requested column to the plan, including types and exact choice labels/values. Check length, precision, requiredness, email format, and file limits wherever metadata is available.
- Confirm lookups are LookupType. Generated schemas in the verified release do **not** include target/relationship metadata: successful CAP creation with explicit targets provides creation evidence, not a fresh target-metadata comparison. For reused relationships or strict verification, inspect Dataverse relationship metadata through an available trusted capability or the maker UI. State verification gaps honestly.
- Compare power.config.json data sources to actual schemas; preserve unrelated entries and the environment.
- Validate edited JSON and file diagnostics. Document created versus reused tables, created versus skipped columns, publication, and any unfinished items.
- Mark checklist items complete only with evidence. Final response: environment, tables/logical names, relationships/file columns, registered artifacts, and outstanding choices or blockers. Do not claim solution membership, app deployment, or business data insertion.

## Failure recovery

| Symptom | Action |
|---|---|
| HTTP 400 after table creation | Stop the sequence. Inspect partial state using a safe schema export or metadata inspection. Do not assume nothing was created or assert a propagation cause without evidence. |
| Table exists but requested fields are absent | After validating the definition and target, retry the same additive CAP operation once. It should reuse the table and add missing fields. Inspect again if it fails; no unbounded retry loop. |
| Existing column is skipped but differs from plan | Report the mismatch. Plan a separately approved metadata update; rerunning creation will not fix it. |
| Lookup target unavailable | Verify target logical name, environment, and parent publication before attempting the dependent field again. |
| Authentication / permission error | Use CAP auth for sign-in failures; for authorization failures request appropriate customization permissions. Do not grant roles automatically. |
| CAP command missing or wrong version | Inspect PATH, extension manifests, and API exports. Use the verified bundled entry point; do not silently install or switch products. |
| CAP dataverse metadata 404 | Verify the table exists in the approved environment; do not create a duplicate merely to satisfy registration. |

Observed recovery: a table-creation call returned HTTP 400 after creating its primary-name-only table. Schema retrieval established partial state; a single idempotent retry added the missing columns and published successfully. This is a recovery example, not proof that every HTTP 400 is transient.

## Packaging for CAP maintainers

Keep this file at `.github/skills/cap-dataverse/SKILL.md` for workspace discovery. A personal copy can live at `~/.copilot/skills/cap-dataverse/SKILL.md`. To ship it with CAP, include it in the extension/CLI's actual skill distribution and discovery workflow; copying it into an arbitrary installed folder does not guarantee agent discovery. Inspect that packaging workflow before changing it.

Keep the name equal to the skill folder name and the description keyword-rich. Reverify CLI flags, exported functions, metadata builders, authentication behavior, and cleanup side effects when CAP changes. No private environment IDs, tenant URLs, credentials, or project-specific publisher defaults belong in this reusable skill.