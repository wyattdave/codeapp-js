---
name: create-dataverse-tables
description: "Use when creating Dataverse tables, columns, choices, file columns, or lookup relationships for CAP - Code Apps; implementing a database schema from markdown or an ER diagram; adding existing Dataverse schemas to a CAP app; or recovering from partial CAP table-creation failures. Uses CAP CLI commands, not Code App Plus or handwritten Web API clients."
argument-hint: "Describe the tables to create or provide a database requirements file."
user-invocable: true
---

# CAP - Code Apps: Dataverse Tables

Create, publish, register, and verify Dataverse tables using **CAP - Code Apps** (`powerdevbox.codeappjsext`). This is not the Code App Plus extension (`powerdevbox.codeappjsplus`).

Check the installed CAP CLI capabilities each time; do not hard-code a developer's home directory, extension version, environment, or publisher prefix.

## Boundaries

- This is a schema workflow, not an app-scaffolding or UI-design workflow. Do not run CAP setup, deploy an app, install a framework, add sample records, or change security roles unless requested.
- Use CAP CLI's existing authentication. Do not require Azure CLI or PAC authentication, extract tokens, create a custom MSAL client, or write a replacement Dataverse HTTP client.
- Do not modify installed extension files or the app's prebuilt helper library.
- Read workspace requirements, configuration, existing schema artifacts, and the decision log before changing anything. Do not overwrite existing definitions or generated artifacts without inspecting them.
- Confirm the target environment and schema before live mutations, especially production. Prior approval is sufficient only for the same target and scope.
- Creation is **not transactional**. A failed call can leave a table or some columns created. Never promise rollback or delete/recreate as an automatic recovery strategy.

## 1. Discover CAP and verify the environment

Read the workspace's root power.config.json. Use its environmentId and region; never substitute a remembered environment.

Use a fresh local VS Code terminal in the target project folder so the extension-provided `CAP` is on PATH. Inspect the command and its version; if multiple CAP installations exist, confirm which one is being run. Verify without mutating Dataverse:

```powershell
CAP --help
CAP table --help
CAP environment --info
```

Run from the target project folder. If `CAP` is unavailable, open a new terminal after the extension activates; do not silently install or switch products. Do not run `CAP dataverse --help`: some versions treat `help` as a table name and query live metadata.

Record environment ID, display name, Dataverse URL, and production/sandbox classification. Check the result matches configuration. If authentication is missing, run `CAP auth`. The user completes browser sign-in; never request passwords, tokens, or MFA codes in chat. Do not switch accounts or environments silently.

## 2. Resolve the schema and obtain approval

Extract all tables, columns, primary names, data types, lookups, and choice labels from the user's requirements. Check workspace artifacts for existing logical names before proposing new tables. Reuse existing tables only after checking their purpose and schema; similar display names are not proof of equivalence.

Ask only about unresolved decisions:

- Publisher prefix: use a confirmed project publisher or ask. CAP's `new` default is not evidence of the user's intended publisher. A prefix does not create a publisher or place tables in a solution.
- Missing choice options: ask for real labels or explicit approval of a temporary placeholder. Never invent financial categories or approval states.
- Ambiguous relationships, ownership, primary names, amount precision, or requiredness when these affect the design.
- Production target and schema approval if not already confirmed.

Present a compact table/relationship plan and creation order. Record approved names, field specs, and a TODO checklist in the project decision log, keeping it concise. Record artifact changes and business rows added/deleted; table creation alone adds no business rows.

### Mapping rules

| Requirement | CAP type / property | Notes |
|---|---|---|
| Identifier with leading zeros | text | Do not assume a numeric type. |
| Email address | email | String with Email format, not a user lookup. |
| Long description | multilineText | Set maxLength explicitly. |
| Exact numeric amount | decimal | Discuss currency if transaction-currency behavior is needed. |
| Currency amount | currency | Dataverse Money semantics; not interchangeable with float. |
| Explicit floating-point amount | float | Double metadata; preserve an explicit user requirement. |
| Single / multiple options | choice / choices | Supply approved labels; verify CLI-assigned integer values after creation. |
| Receipt or attachment | file | Native File column; maxSizeInKB defaults to 32768. |
| Reference to another table | lookup | targetEntity is the singular logical name. |
| Business process status | choice | Do not overwrite Dataverse statecode/statuscode. |

Other verified CAP types: autonumber, phone, url, ticker, timezone, language, richText, wholeNumber, bigInt, yesNo, dateTime, dateOnly, image. Check the installed implementation for exact metadata behavior and supported options.

Each table has a primary name column in addition to its generated GUID primary key. Use `--primary-name` and `--primary-display-name` to reuse a requested name field; do not duplicate it with `--field`. The primary name is text with RequiredLevel None. Autonumber is supported for additional fields, not as a primary-name setting through this command.

Use explicit SchemaNames with an approved prefix and alphanumeric suffix, such as example_Department. Logical names are lowercase. The CLI's lookup field spec accepts a target logical name but not an explicit relationship schema name; check for collisions when several tables use similarly named lookups. If explicit relationship names are required, stop and agree on another supported workflow before creating them.

Ownership defaults to UserOwned (user/team ownership); OrganizationOwned is also supported. Choose intentionally. This command does not configure business-unit security, field security, access teams, or role privileges.

Build dependencies from lookup targets. Create parent/reference tables before children. For circular references, create both tables without the cyclic lookup fields, then add those fields through a second additive pass. Do not parallelize dependent mutations.

## 3. Create and publish using CAP CLI

Use `CAP table --help` to verify the installed options. Run **one table at a time**, in dependency order, from the target project folder. Pass the confirmed environment explicitly. For example, after replacing the sample names and environment with the approved values:

```powershell
CAP table --display-name 'Department' --schema-name 'example_Department' --publisher-prefix 'example' --plural-name 'Departments' --primary-name 'example_DepartmentName' --primary-display-name 'Department Name' --ownership UserOwned --field 'Code:text:maxLength=50' --environment $environmentId
CAP table --display-name 'Request' --schema-name 'example_Request' --publisher-prefix 'example' --plural-name 'Requests' --primary-name 'example_RequestName' --primary-display-name 'Request Name' --ownership UserOwned --field 'Department:lookup:example_department' --field 'Requester Email:email:maxLength=320' --field 'Description:multilineText:maxLength=2000' --field 'Amount:decimal:precision=2' --field 'Status:choice:Open|Closed' --field 'Document:file:maxSizeInKB=32768' --environment $environmentId
```

The CLI accepts repeated `--field` specs of `Display Name:type`, `Display Name:type:key=value`, `Status:choice:Open|Closed`, or `Department:lookup:example_department`. Quote specs containing spaces or `|` in PowerShell. Non-choice field properties are comma-separated `key=value` pairs; inspect the installed CLI before relying on a property. Choice values are assigned implicitly (starting at 100000000); this CLI syntax cannot supply explicit option integers, labels containing `|`, or global/multilingual choices. If those are required, stop and agree on a supported alternative before creating the table.

Even with all flags supplied, an interactive terminal may prompt `Add a column? [y/N]:`; answer `N` after the listed columns, one prompt at a time. Do not invent `--json`, `--file`, `--non-interactive`, or dry-run flags. Check exit status and output before proceeding; record created/reused tables, created/skipped columns, and publication.

**Idempotence is additive only:** CAP queries exact schema/logical names, creates missing tables, skips existing columns by logical name, adds missing columns, and publishes by default. It does not compare or update existing column types, option labels/values, requiredness, precision, relationship targets, or table settings. A skipped field is not proof that the deployed definition matches the plan. Never use repeat creation as a schema migration tool.

## 4. Register schemas without losing source files

**Creation and registration are different operations.** `CAP table` creates metadata. `CAP dataverse --<logical-name>` registers an existing table, updates the app's databaseReferences, and downloads its schema; it does not create the table.

**Destructive cleanup warning:** some CAP CLI versions recursively remove the entire src and .power directories after generation, not just newly generated files. Inspect the workspace and installed registration behavior first. Do not run it against valuable source/configuration directories, including untracked work, without explicit approval or an isolated approach.

If those directories contain user work, use a fresh disposable CAP workspace outside the source tree, with a minimal approved environment configuration. Run schema export there, inspect outputs, then merge only the needed databaseReferences and schema artifacts into the real project using file edits. Preserve unrelated configuration. Do not delete the original directories or treat a backup as automatic permission for destruction.

Once the workspace is safe for registration, run for each successfully published table:

```powershell
CAP dataverse --example_department --environment $environmentId
```

Set `$environmentId` from the confirmed plan. The extension equivalent is `codeappjsext.connections`: **CodeAppJS: Add Dataverse Schema**.

In the verified release, schema JSON is moved to dist/config and data sources are added beneath databaseReferences.default.cds.dataSources in power.config.json. Read the actual outputs; filenames and friendly data-source keys derive from table labels and may differ from logical names. Report collisions rather than overwriting another table's artifact.

Use the returned entitySetName for app CRUD, not the friendly config key or a guessed plural. Keep logicalName singular and primary key GUID metadata intact. Do not generate an app or add runtime registration code unless the request includes app wiring.

## 5. Verify and report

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
| CAP command missing or wrong version | Open a new VS Code terminal; inspect PATH and the installed CLI version. Do not silently install or switch products. |
| CAP dataverse metadata 404 | Verify the table exists in the approved environment; do not create a duplicate merely to satisfy registration. |

Observed recovery: a table-creation call returned HTTP 400 after creating its primary-name-only table. Schema retrieval established partial state; a single idempotent retry added the missing columns and published successfully. This is a recovery example, not proof that every HTTP 400 is transient.

Reverify CLI flags, authentication behavior, and cleanup side effects when CAP changes. No private environment IDs, tenant URLs, credentials, or project-specific publisher defaults belong in this reusable skill.