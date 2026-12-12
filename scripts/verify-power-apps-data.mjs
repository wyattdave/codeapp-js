import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundlePath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, "codeApp", "dist", "power-apps-data.js");
const bundle = await readFile(bundlePath, "utf8");
assert.match(bundle, /Bundled from @microsoft\/power-apps v1\.6\.1\b/);
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundle).toString("base64")}`;
const requests = [];
const recordId = "00000000-0000-0000-0000-000000000001";
let responseBody = { id: "1" };
let responseStatus = 200;
let transportError;
let initializeCalls = 0;
const bridge = {
  async initialize() { initializeCalls++; },
  async executePluginAsync(service, action, params) {
    if (service === "PublishedAppTelemetry") return;
    if (action === "loadNonCompositeConnectionsAsync" || action === "resolveCompositeConnectionsAsync") return {};
    if (action === "getContext") return { user: { fullName: "Example", systemUserId: recordId } };
    if (action === "loadAppConnectionsAsync_v2") {
      return {
        widgets: { apiId: "shared_test", connectionName: "connection", runtimeUrl: "https://connector.example/connections/" },
        sql: { apiId: "shared_sql", connectionName: "sql-connection", runtimeUrl: "https://sql.example/connections/", datasetName: "database" },
      };
    }
    if (action === "getAppCdsDataSourceConfigsAsync") {
      return {
        accounts: { entitySetName: "accounts", logicalName: "account", runtimeUrl: "https://org.crm.dynamics.com/api/data/v9.2/" },
        contacts: { entitySetName: "contacts", logicalName: "contact", runtimeUrl: "https://org.crm.dynamics.com/api/data/v9.2/" },
      };
    }
    if (action === "getAppDynamicResourceAccessTokenAsync" || action === "getAppAccessTokenAsync") return "test-token";
    if (action === "sendHttpAsync") {
      requests.push(params[0]);
      if (transportError) throw transportError;
      return [{ status: responseStatus, headers: { "Content-Type": "application/json" } }, new TextEncoder().encode(JSON.stringify(responseBody)).buffer];
    }
    throw new Error(`Unexpected bridge call: ${service}.${action}`);
  },
};
const previousBridge = globalThis.powerAppsBridge;
const previousWindow = globalThis.window;
try {
  globalThis.powerAppsBridge = bridge;
  // Importing in a browser must not replace an injected host bridge.
  globalThis.window = {};
  const sdk = await import(moduleUrl);
  assert.equal(globalThis.powerAppsBridge, bridge);
  delete globalThis.window;

  const legacyExports = [
    "callActionAsync",
    "createMockDataExecutor",
    "getAssociatedMenuBehaviorName",
    "getAssociatedMenuGroupName",
    "getAttributeRequiredLevelName",
    "getAttributeTypeCodeName",
    "getCascadeTypeName",
    "getClient",
    "getContext",
    "getEntityClusterModeName",
    "getOwnershipTypeName",
    "getPrivilegeTypeName",
    "getRelationshipTypeName",
    "getSecurityTypesName",
    "initializeLogger",
    "setConfig",
    "setDataOperationExecutor",
  ];
  for (const exportName of legacyExports) {
    assert.equal(typeof sdk[exportName], "function", `Missing legacy export: ${exportName}`);
  }
  assert.equal(typeof sdk.serializeMultiSelectPicklistFields, "function");
  assert.equal(typeof sdk.deserializeMultiSelectPicklistFields, "function");

  const client = sdk.getClient({});
  for (const methodName of [
    "createRecordAsync",
    "deleteRecordAsync",
    "executeAsync",
    "retrieveMultipleRecordsAsync",
    "retrieveRecordAsync",
    "updateRecordAsync",
    "uploadFileToRecord",
    "downloadFileFromRecord",
    "downloadImageFromRecord",
    "deleteFileOrImageFromRecord",
    "retrieveSavedQueryAsync",
  ]) {
    assert.equal(typeof client[methodName], "function", `Missing client method: ${methodName}`);
  }

  sdk.setDataOperationExecutor(sdk.createMockDataExecutor({ accounts: { "1": { name: "Example" } } }));
  const result = await client.retrieveRecordAsync("accounts", "1");
  assert.deepEqual(result, { success: true, data: { name: "Example" } });
  assert.deepEqual(await client.retrieveMultipleRecordsAsync("accounts"), { success: true, data: [{ name: "Example" }] });
  const unsupportedQuery = await client.retrieveSavedQueryAsync("accounts", recordId);
  assert.equal(unsupportedQuery.success, false);
  assert.match(unsupportedQuery.error.message, /not supported/);

  // Every legacy wrapper must forward its arguments and return success/error results unchanged.
  const binary = new Uint8Array([1, 2, 3]);
  const legacyCalls = {
    createRecordAsync: ["accounts", { name: "Example" }],
    deleteRecordAsync: ["accounts", recordId, "north"],
    executeAsync: [{ dataverseRequest: { action: "example", parameters: {} } }],
    retrieveMultipleRecordsAsync: ["accounts", { select: ["name"] }],
    retrieveRecordAsync: ["accounts", recordId, { select: ["name"] }],
    updateRecordAsync: ["accounts", recordId, { name: "Updated" }, "north"],
    uploadFileToRecord: ["accounts", recordId, "file", "example.bin", binary, "north"],
    downloadFileFromRecord: ["accounts", recordId, "file", "north"],
    downloadImageFromRecord: ["accounts", recordId, "image", true],
    deleteFileOrImageFromRecord: ["accounts", recordId, "file", "north"],
  };
  for (const [method, args] of Object.entries(legacyCalls)) {
    for (const expected of [{ success: true, data: binary }, { success: false, data: null, error: { message: "Expected failure" } }]) {
      sdk.setDataOperationExecutor({
        async [method](...received) {
          assert.deepEqual(received, args, `${method} arguments changed`);
          return expected;
        },
      });
      assert.equal(await client[method](...args), expected, `${method} result changed`);
    }
  }

  const picklist = { choices: [100, 200], empty: [] };
  const serialized = sdk.serializeMultiSelectPicklistFields(picklist, ["choices", "empty"]);
  assert.deepEqual(serialized, { choices: "100,200", empty: null });
  assert.deepEqual(picklist, { choices: [100, 200], empty: [] });
  sdk.deserializeMultiSelectPicklistFields(serialized, ["choices"]);
  assert.deepEqual(serialized.choices, [100, 200]);

  sdk.setDataOperationExecutor(undefined);
  const accounts = sdk.getClient({ accounts: { dataSourceType: "Dataverse", primaryKey: "accountid" } });
  assert.equal((await accounts.retrieveRecordAsync("accounts", recordId)).success, true);
  const contacts = sdk.getClient({ contacts: { dataSourceType: "Dataverse", primaryKey: "contactid" } });
  assert.equal((await contacts.retrieveRecordAsync("contacts", recordId)).success, true);
  assert.equal((await accounts.retrieveRecordAsync("contacts", recordId)).success, true);
  assert.equal(requests.at(-1).url, `https://org.crm.dynamics.com/api/data/v9.0/contacts(${recordId})`);
  // A newer client must also retain an earlier module's data source.
  assert.equal((await contacts.retrieveRecordAsync("accounts", recordId)).success, true);

  assert.equal((await accounts.updateRecordAsync("accounts", recordId, { name: "Updated" })).success, true);
  assert.equal(requests.at(-1).url, `https://org.crm.dynamics.com/api/data/v9.0/accounts(${recordId})`);
  assert.equal(JSON.parse(requests.at(-1).headers.BatchInfo).headers["If-Match"], "*");
  assert.equal(requests.at(-1).headers["If-Match"], undefined);
  assert.equal((await accounts.updateRecordAsync("accounts", recordId, { name: "Updated" }, "north")).success, true);
  assert.equal(requests.at(-1).url, `https://org.crm.dynamics.com/api/data/v9.0/accounts(accountid=${recordId},partitionid='north')`);
  assert.equal(JSON.parse(requests.at(-1).headers.BatchInfo).headers["If-Match"], "*");
  assert.deepEqual(await sdk.callActionAsync({}, "new_TestAction", { name: "test" }), {
    success: true, data: { id: "1" }, error: null,
  });
  assert.equal((await sdk.getContext()).user.systemUserId, recordId);
  assert.equal(initializeCalls, 1);

  // New options must be forwarded without changing existing filters, counts or paging.
  const nextLink = "https://org.crm.dynamics.com/api/data/v9.0/accounts?$skiptoken=page%202";
  responseBody = { value: [{ name: "Example" }], "@odata.count": 42, "@odata.nextLink": nextLink };
  const list = await accounts.retrieveMultipleRecordsAsync("accounts", {
    select: ["name"], filter: "statecode eq 0", orderBy: ["name asc"], top: 10, skip: 0,
    count: true, maxPageSize: 25, expand: [" primarycontactid($select=fullname) "],
    apply: "groupby((name),aggregate($count as total))",
  });
  assert.equal(list.success, true);
  assert.deepEqual(list.data, [{ name: "Example" }]);
  assert.equal(list.count, 42);
  assert.equal(list.nextLink, nextLink);
  assert.equal(list.skipToken, "page 2");
  const query = new URL(requests.at(-1).url).searchParams;
  assert.equal(query.get("$select"), "name");
  assert.equal(query.get("$filter"), "statecode eq 0");
  assert.equal(query.get("$orderby"), "name asc");
  assert.equal(query.get("$top"), "10");
  assert.equal(query.get("$count"), "true");
  assert.equal(query.get("$expand"), "primarycontactid($select=fullname)");
  assert.equal(query.get("$apply"), "groupby((name),aggregate($count as total))");
  assert.match(JSON.parse(requests.at(-1).headers.BatchInfo).headers.Prefer, /odata.maxpagesize=25/);
  assert.equal((await accounts.retrieveMultipleRecordsAsync("accounts", { skipToken: "page 2" })).success, true);
  assert.equal(new URL(requests.at(-1).url).searchParams.get("$skiptoken"), "page 2");
  assert.equal((await accounts.retrieveMultipleRecordsAsync("accounts", null)).success, true, "Keep 1.4.0's null-options behaviour");

  assert.equal((await accounts.retrieveSavedQueryAsync("accounts", ` ${recordId} `, { maxPageSize: 10 })).success, true);
  assert.equal(new URL(requests.at(-1).url).searchParams.get("savedQuery"), recordId);
  assert.match(JSON.parse(requests.at(-1).headers.BatchInfo).headers.Prefer, /odata.maxpagesize=10/);
  assert.equal((await accounts.retrieveSavedQueryAsync("accounts", recordId, { nextLink })).success, true);
  assert.equal(requests.at(-1).url, nextLink);
  // Invalid query inputs must fail without issuing HTTP requests or leaking a token to another host.
  const requestCount = requests.length;
  for (const invalidId of ["", "not-a-guid", "x) or true", null]) {
    const invalid = await accounts.retrieveSavedQueryAsync("accounts", invalidId);
    assert.equal(invalid.success, false);
    assert.ok(invalid.error.message);
  }
  for (const invalidLink of ["/accounts?page=2", "https://other.example/api/data/v9.0/accounts", "https://org.crm.dynamics.com/api/data/v9.0/contacts"]) {
    assert.equal((await accounts.retrieveSavedQueryAsync("accounts", recordId, { nextLink: invalidLink })).success, false);
  }
  for (const options of [{ expand: "contact" }, { expand: [""] }, { apply: 1 }]) {
    assert.equal((await accounts.retrieveMultipleRecordsAsync("accounts", options)).success, false);
  }
  assert.equal(requests.length, requestCount);

  // Exercise both corrected table URL shapes and the SQL stored-procedure path.
  responseBody = { id: "1" };
  const connectors = sdk.getClient({
    widgets: { dataSourceType: "Connector", tableId: "widgets" },
    sql: { dataSourceType: "Connector", tableId: "dbo.items", version: "v2", apis: { Run: { method: "POST", path: "/dbo.Run", parameters: [] } } },
  });
  assert.equal((await connectors.retrieveMultipleRecordsAsync("widgets")).success, true);
  assert.equal(requests.at(-1).url, "https://connector.example/connections/connection/tables/widgets/items");
  assert.equal((await connectors.retrieveMultipleRecordsAsync("sql")).success, true);
  assert.equal(requests.at(-1).url, "https://sql.example/connections/sql-connection/v2/datasets/database/tables/dbo.items/items");
  assert.equal((await connectors.executeAsync({ connectorOperation: { tableName: "sql", operationName: "Run", parameters: {} } })).success, true);
  assert.equal(requests.at(-1).url, "https://sql.example/connections/sql-connection/v2/datasets/database/procedures/dbo.Run");
  assert.equal(requests.at(-1).method, "POST");
  assert.equal((await connectors.retrieveSavedQueryAsync("widgets", recordId)).success, false);
  assert.equal((await accounts.retrieveRecordAsync("accounts", recordId)).success, true);
  assert.equal((await contacts.retrieveRecordAsync("contacts", recordId)).success, true);

  responseStatus = 400;
  responseBody = { error: { message: "Action rejected" } };
  assert.deepEqual(await sdk.callActionAsync({}, "new_TestAction", {}), {
    success: false, data: null, error: { message: "Action rejected" },
  });
  responseStatus = 204;
  responseBody = null;
  assert.deepEqual(await sdk.callActionAsync({}, "new_TestAction"), { success: true, data: null, error: null });
  transportError = new Error("Transport unavailable");
  const failedAction = await sdk.callActionAsync({}, "new_TestAction");
  assert.equal(failedAction.success, false);
  assert.equal(failedAction.data, null);
  assert.ok(failedAction.error);

  // Test bridge safeguards using deterministic timers, without waiting 8 or 30 seconds.
  const timers = new Map();
  let timerId = 0;
  let channel;
  const sent = [];
  const fakeWindow = {
    MessageChannel: class {
      constructor() {
        this.port1 = { postMessage(message) { sent.push(message); } };
        this.port2 = {};
        channel = this;
      }
    },
    setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { callback, delay }); return id; },
  };
  // clearTimeout is global in the maintained compatibility bridge.
  const previousClearTimeout = globalThis.clearTimeout;
  globalThis.clearTimeout = (id) => timers.delete(id);
  globalThis.window = fakeWindow;
  try {
    const importWithFallback = async (name) => {
      delete globalThis.powerAppsBridge;
      await import(`${moduleUrl}#${name}`);
      return globalThis.powerAppsBridge;
    };
    fakeWindow.parent = fakeWindow;
    const standalone = await importWithFallback("standalone");
    await assert.rejects(standalone.initialize(), /Power Apps host was not detected/);
    fakeWindow.parent = { postMessage() {} };
    const timedOut = await importWithFallback("init-timeout");
    const initializing = timedOut.initialize();
    const initRejection = assert.rejects(initializing, /Timed out waiting for the Power Apps host/);
    const initTimer = [...timers.values()].find((timer) => timer.delay === 8000);
    assert.ok(initTimer, "Keep the 8-second initialization timeout");
    initTimer.callback();
    await initRejection;
    timers.clear();

    let handshake;
    fakeWindow.parent = { postMessage(...args) { handshake = args; } };
    const connected = await importWithFallback("connected");
    const connectedPromise = connected.initialize();
    assert.equal(handshake[0].messageType, "initCommunicationWithPort");
    assert.deepEqual(handshake[2], [channel.port2]);
    channel.port1.onmessage({ data: { messageType: "initCommunication", antiCSRFToken: "csrf" } });
    await connectedPromise;
    assert.equal(timers.size, 0);
    const updates = [];
    const pluginCall = connected.executePluginAsync("Test", "read", ["arg"], (value) => updates.push(value));
    const message = sent.at(-1);
    assert.equal(message.antiCSRFToken, "csrf");
    assert.deepEqual(message.actionArgs, ["arg"]);
    channel.port1.onmessage({ data: { isPluginCall: true, callbackId: message.callbackId, keepCallback: true, args: ["progress"] } });
    channel.port1.onmessage({ data: { isPluginCall: true, callbackId: message.callbackId, status: 1, args: ["done"] } });
    assert.equal(await pluginCall, "done");
    assert.deepEqual(updates, ["progress"]);
    assert.equal(timers.size, 0);
    const hangingCall = connected.executePluginAsync("Test", "hang");
    const callRejection = assert.rejects(hangingCall, /Timed out waiting for Test.hang/);
    const callTimer = [...timers.values()].find((timer) => timer.delay === 30000);
    assert.ok(callTimer, "Keep the 30-second plugin-call timeout");
    callTimer.callback();
    await callRejection;
    assert.equal(Object.keys(connected._callbacks).length, 0);
  } finally {
    globalThis.clearTimeout = previousClearTimeout;
  }
} finally {
  if (previousBridge === undefined) delete globalThis.powerAppsBridge;
  else globalThis.powerAppsBridge = previousBridge;
  if (previousWindow === undefined) delete globalThis.window;
  else globalThis.window = previousWindow;
}

console.log("Verified SDK 1.6.1: legacy API, merged sources, Dataverse updates/actions, saved queries, paging, expand/apply, connector URLs, context, and bridge safeguards.");
