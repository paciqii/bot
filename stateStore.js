const { MongoClient, ServerApiVersion } = require("mongodb");
const { MAX_IMAGE_BYTES } = require("../utils/persistentImage");

const DEFAULT_DB_NAME = "testslave1234";
const MONGODB_TLS_ERROR_PATTERN = /(ssl3_read_bytes|tlsv1 alert internal error|tls handshake)/i;

let mongoClient = null;
let mongoDb = null;
let connectPromise = null;
let schemaEnsured = false;
const automodEscalationFallback = new Map();
const messageXpRuntimeCache = new Map();
const messageXpTaskQueue = new Map();
const dailyMessageActivityPending = new Map();
let dailyMessageActivityFlushTimer = null;
const DAILY_MESSAGE_ACTIVITY_FLUSH_INTERVAL_MS = 15000;
const DAILY_MESSAGE_ACTIVITY_BATCH_TRIGGER = 100;

const REQUIRED_COLLECTION_INDEXES = {
  counting_states: [{ key: { updatedAt: -1 }, name: "updatedAt_-1" }],
  active_giveaways: [{ key: { endAtMs: 1 }, name: "endAtMs_1" }],
  completed_giveaways: [{ key: { lookupIds: 1 }, name: "lookupIds_1" }],
  invite_stats: [
    { key: { guildId: 1, userId: 1 }, name: "guildId_1_userId_1" },
    { key: { guildId: 1, totalInvites: -1 }, name: "guildId_1_totalInvites_-1" },
    { key: { guildId: 1, updatedAt: -1 }, name: "guildId_1_updatedAt_-1" }
  ],
  invite_member_joins: [
    { key: { guildId: 1, memberId: 1 }, name: "guildId_1_memberId_1" },
    { key: { guildId: 1, inviterId: 1 }, name: "guildId_1_inviterId_1" },
    { key: { guildId: 1, updatedAt: -1 }, name: "guildId_1_updatedAt_-1" }
  ],
  economy_profiles: [
    { key: { guildId: 1, userId: 1 }, name: "guildId_1_userId_1" },
    { key: { guildId: 1, balance: -1 }, name: "guildId_1_balance_-1" },
    { key: { guildId: 1, updatedAt: -1 }, name: "guildId_1_updatedAt_-1" }
  ],
  message_xp: [
    { key: { guildId: 1, xp: -1 }, name: "guildId_1_xp_-1" },
    { key: { guildId: 1, messageCount: -1 }, name: "guildId_1_messageCount_-1" },
    { key: { guildId: 1, userId: 1 }, name: "guildId_1_userId_1" }
  ],
  message_activity_daily: [
    { key: { guildId: 1, userId: 1, dateKey: 1 }, name: "guildId_1_userId_1_dateKey_1" },
    { key: { guildId: 1, dateKey: 1 }, name: "guildId_1_dateKey_1" },
    { key: { guildId: 1, userId: 1, updatedAt: -1 }, name: "guildId_1_userId_1_updatedAt_-1" }
  ],
  auto_responses: [
    { key: { guildId: 1, triggerLower: 1 }, name: "guildId_1_triggerLower_1" },
    { key: { guildId: 1, updatedAt: -1 }, name: "guildId_1_updatedAt_-1" }
  ],
  sticky_messages: [
    { key: { guildId: 1, channelId: 1 }, name: "guildId_1_channelId_1" },
    { key: { guildId: 1, updatedAt: -1 }, name: "guildId_1_updatedAt_-1" }
  ],
  stock_configs: [
    { key: { guildId: 1 }, name: "guildId_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  ticket_status_panels: [
    { key: { guildId: 1 }, name: "guildId_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  ticket_access_roles: [
    { key: { guildId: 1 }, name: "guildId_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  thread_ticket_configs: [
    { key: { guildId: 1 }, name: "guildId_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  bnsify_users: [
    { key: { guildId: 1, userId: 1 }, name: "guildId_1_userId_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  startup_notices: [
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  ticket_counters: [
    { key: { guildId: 1 }, name: "guildId_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  ticket_tos_acceptances: [
    { key: { guildId: 1, channelId: 1 }, name: "guildId_1_channelId_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  ticket_queue_entries: [
    { key: { guildId: 1, queuedAtMs: 1 }, name: "guildId_1_queuedAtMs_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  vouch_counters: [
    { key: { guildId: 1, channelId: 1 }, name: "guildId_1_channelId_1" },
    { key: { guildId: 1, creatorKey: 1 }, name: "guildId_1_creatorKey_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  vouches: [
    { key: { guildId: 1, messageId: 1 }, name: "guildId_1_messageId_1" },
    { key: { guildId: 1, creatorKey: 1, vouchNumber: 1 }, name: "guildId_1_creatorKey_1_vouchNumber_1" },
    { key: { guildId: 1, ticketId: 1 }, name: "guildId_1_ticketId_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ],
  automod_escalations: [
    { key: { guildId: 1, userId: 1 }, name: "guildId_1_userId_1" },
    { key: { updatedAt: -1 }, name: "updatedAt_-1" }
  ]
};

function normalizeAutoResponseTrigger(rawValue) {
  return String(rawValue || "").trim().toLowerCase();
}

function normalizeTicketAccessRoleIds(rawRoleIds) {
  if (!Array.isArray(rawRoleIds)) return [];
  return [
    ...new Set(
      rawRoleIds
        .map((roleId) => String(roleId || "").trim())
        .filter((roleId) => /^\d{17,20}$/.test(roleId))
    )
  ].slice(0, 100);
}

function normalizeTicketAccessRoleConfig(rawConfig = {}) {
  const guildId = String(rawConfig?.guildId || rawConfig?._id || "").trim();
  if (!guildId) return null;

  const blacklistedRoleIds = normalizeTicketAccessRoleIds(rawConfig?.blacklistedRoleIds);
  const blacklistSet = new Set(blacklistedRoleIds);
  const whitelistedRoleIds = normalizeTicketAccessRoleIds(rawConfig?.whitelistedRoleIds).filter(
    (roleId) => !blacklistSet.has(roleId)
  );

  return {
    guildId,
    blacklistedRoleIds,
    whitelistedRoleIds,
    updatedByUserId: String(rawConfig?.updatedByUserId || "").trim() || null,
    updatedAtMs:
      Number(rawConfig?.updatedAtMs) > 0
        ? Number(rawConfig.updatedAtMs)
        : rawConfig?.updatedAt instanceof Date
          ? rawConfig.updatedAt.getTime()
          : Date.now()
  };
}

function normalizeAutoResponseConfig(rawConfig = {}) {
  const trigger = String(rawConfig?.trigger || "").trim();
  const triggerLower = normalizeAutoResponseTrigger(trigger);
  const response = String(rawConfig?.response || "");
  const rawMatchMode = String(rawConfig?.matchMode || "").trim().toLowerCase();
  const matchMode = ["exact", "starts_with", "ends_with"].includes(rawMatchMode)
    ? rawMatchMode
    : "contains";
  const buttonLabel = String(rawConfig?.button?.label || "").trim();
  const buttonUrl = String(rawConfig?.button?.url || "").trim();

  return {
    guildId: String(rawConfig?.guildId || "").trim(),
    trigger,
    triggerLower,
    response,
    matchMode,
    embed: rawConfig?.embed === true,
    suppressMentions: rawConfig?.suppressMentions !== false,
    silent: rawConfig?.silent === true,
    replyToMessage: rawConfig?.replyToMessage === true,
    ignoreBots: rawConfig?.ignoreBots !== false,
    deleteTrigger: rawConfig?.deleteTrigger === true,
    deleteReplySeconds: Math.max(0, Math.min(604800, Number(rawConfig?.deleteReplySeconds || 0))),
    cooldownSeconds: Math.max(0, Math.min(86400, Number(rawConfig?.cooldownSeconds || 0))),
    channelId: String(rawConfig?.channelId || "").trim() || null,
    requiredRoleId: String(rawConfig?.requiredRoleId || "").trim() || null,
    ignoredRoleId: String(rawConfig?.ignoredRoleId || "").trim() || null,
    triggerReaction: String(rawConfig?.triggerReaction || "").trim() || null,
    replyReaction: String(rawConfig?.replyReaction || "").trim() || null,
    button: buttonLabel && /^https?:\/\//i.test(buttonUrl) ? { label: buttonLabel, url: buttonUrl } : null,
    media: normalizeStickyMedia(rawConfig?.media),
    source: String(rawConfig?.source || "legacy").trim() || "legacy",
    createdByUserId: String(rawConfig?.createdByUserId || "").trim() || null
  };
}

function normalizeThreadTicketRoleIds(roleIds) {
  if (!Array.isArray(roleIds)) return [];

  const uniqueIds = [];
  const seen = new Set();
  for (const rawRoleId of roleIds) {
    const roleId = String(rawRoleId || "").trim();
    if (!roleId || seen.has(roleId)) continue;
    seen.add(roleId);
    uniqueIds.push(roleId);
    if (uniqueIds.length >= 5) break;
  }

  return uniqueIds;
}

function mapToObject(value) {
  if (!(value instanceof Map)) return {};
  const output = {};
  for (const [key, mapValue] of value.entries()) {
    output[key] = mapValue;
  }
  return output;
}

function objectToMap(value) {
  const output = new Map();
  if (!value || typeof value !== "object") return output;

  for (const [key, objectValue] of Object.entries(value)) {
    output.set(key, objectValue);
  }

  return output;
}

function resolveMongoUri() {
  const template = String(process.env.MONGODB_URI || "").trim();
  const password = String(process.env.MONGODB_DB_PASSWORD || "").trim();

  if (!template) {
    console.warn("MongoDB is not configured: set MONGODB_URI to enable persistent state.");
    return null;
  }

  if (template.includes("<db_password>")) {
    if (!password) {
      console.warn(
        "MongoDB is not configured: set MONGODB_DB_PASSWORD (or full MONGODB_URI) to enable persistent state."
      );
      return null;
    }
    return template.replace("<db_password>", encodeURIComponent(password));
  }

  return template;
}

function envFlag(name) {
  return String(process.env[name] || "").trim().toLowerCase() === "true";
}

function withMongoQueryParam(uri, key, value) {
  const rawUri = String(uri || "").trim();
  if (!rawUri || !rawUri.startsWith("mongodb")) return rawUri;

  const existingParamRegex = new RegExp(`(?:[?&])${key}=`, "i");
  if (existingParamRegex.test(rawUri)) return rawUri;

  const separator = rawUri.includes("?") ? "&" : "?";
  return `${rawUri}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

function buildMongoConnectAttempts(mongoUri) {
  const baseServerApi = {
    version: ServerApiVersion.v1,
    strict: false,
    deprecationErrors: false
  };

  const baseOptions = {
    serverApi: baseServerApi,
    serverSelectionTimeoutMS: 20000,
    connectTimeoutMS: 20000
  };

  const attempts = [
    {
      name: "default",
      uri: mongoUri,
      options: baseOptions
    },
    {
      name: "no-server-api",
      uri: mongoUri,
      options: {
        serverSelectionTimeoutMS: 20000,
        connectTimeoutMS: 20000
      }
    }
  ];

  const forcedTlsUri = withMongoQueryParam(mongoUri, "tls", "true");
  if (forcedTlsUri !== mongoUri) {
    attempts.push({
      name: "forced-tls-uri",
      uri: forcedTlsUri,
      options: {
        serverSelectionTimeoutMS: 20000,
        connectTimeoutMS: 20000
      }
    });
  }

  if (envFlag("MONGODB_TLS_INSECURE")) {
    attempts.push({
      name: "insecure-tls",
      uri: forcedTlsUri,
      options: {
        tls: true,
        tlsAllowInvalidCertificates: true,
        tlsAllowInvalidHostnames: true,
        serverSelectionTimeoutMS: 20000,
        connectTimeoutMS: 20000
      }
    });
  }

  return attempts;
}

const COLLECTIONS_TO_RESET_ON_STARTUP = [];

async function resetCollectionsOnStartup(db) {
  if (!db) return;
  try {
    const existingCollectionsRaw = await db.listCollections({}, { nameOnly: true }).toArray();
    const existingCollections = new Set(existingCollectionsRaw.map((item) => item.name));

    for (const collectionName of COLLECTIONS_TO_RESET_ON_STARTUP) {
      if (existingCollections.has(collectionName)) {
        await db.collection(collectionName).drop();
        console.log(`[StateStore] Dropped old collection: ${collectionName}`);
      }
    }
  } catch (error) {
    console.warn("[StateStore] Failed to reset collections on startup:", error?.message || error);
  }
}

async function setTicketQueueOrderStatus(guildId, channelId, orderStatus) {
  const guildKey = String(guildId || "").trim();
  const channelKey = String(channelId || "").trim();
  if (!guildKey || !channelKey) return false;

  const collection = await getCollection("ticket_queue_entries");
  if (!collection) return false;

  const rawStatus = String(orderStatus || "").trim().toLowerCase();
  const normalizedStatus =
    rawStatus === "completed" || rawStatus === "done" || rawStatus === "finished"
      ? "completed"
      : rawStatus === "in_progress" || rawStatus === "in-progress" || rawStatus === "in progress" || rawStatus === "started"
        ? "in_progress"
        : "waiting";

  try {
    const nowMs = Date.now();
    const result = await collection.updateOne(
      { _id: channelKey, guildId: guildKey },
      {
        $set: {
          orderStatus: normalizedStatus,
          updatedAtMs: nowMs,
          updatedAt: new Date(nowMs)
        }
      }
    );
    return Number(result?.matchedCount || 0) > 0;
  } catch {
    return false;
  }
}

async function getTicketQueueSnapshotByOwner(guildId, ownerId) {
  const guildKey = String(guildId || "").trim();
  const ownerKey = String(ownerId || "").trim();
  if (!guildKey || !ownerKey) {
    return {
      ok: false,
      channelId: null,
      queueNumber: null,
      ordersAhead: null,
      totalInQueue: 0,
      orderItems: null,
      selectedForm: null,
      orderStatus: null
    };
  }

  const collection = await getCollection("ticket_queue_entries");
  if (!collection) {
    return {
      ok: false,
      channelId: null,
      queueNumber: null,
      ordersAhead: null,
      totalInQueue: 0,
      orderItems: null,
      selectedForm: null,
      orderStatus: null
    };
  }

  const normalizeQueueStatus = (value) => {
    const raw = String(value || "").trim().toLowerCase();
    if (raw === "completed" || raw === "done" || raw === "finished") return "completed";
    if (raw === "in_progress" || raw === "in-progress" || raw === "in progress" || raw === "started") {
      return "in_progress";
    }
    return "waiting";
  };

  try {
    const docs = await collection
      .find(
        { guildId: guildKey, isStartedQueueEntry: true },
        { projection: { _id: 1, ownerId: 1, orderItems: 1, selectedForm: 1, orderStatus: 1 } }
      )
      .sort({ queuedAtMs: 1, createdAt: 1, _id: 1 })
      .toArray();

    const ownedDocs = docs.filter((doc) => String(doc?.ownerId || "") === ownerKey);
    if (!ownedDocs.length) {
      return {
        ok: true,
        channelId: null,
        queueNumber: null,
        ordersAhead: null,
        totalInQueue: docs.filter((doc) => normalizeQueueStatus(doc?.orderStatus) !== "completed").length,
        orderItems: null,
        selectedForm: null,
        orderStatus: null
      };
    }

    const activeOwnedDocs = ownedDocs.filter((doc) => normalizeQueueStatus(doc?.orderStatus) !== "completed");
    if (!activeOwnedDocs.length) {
      return {
        ok: true,
        channelId: null,
        queueNumber: null,
        ordersAhead: null,
        totalInQueue: docs.filter((doc) => normalizeQueueStatus(doc?.orderStatus) !== "completed").length,
        orderItems: null,
        selectedForm: null,
        orderStatus: null
      };
    }

    const targetDoc = activeOwnedDocs[0];

    const activeDocs = docs.filter((doc) => normalizeQueueStatus(doc?.orderStatus) !== "completed");
    const queueIndex = activeDocs.findIndex((doc) => String(doc?._id || "") === String(targetDoc?._id || ""));

    return {
      ok: true,
      channelId: String(targetDoc?._id || "").trim() || null,
      queueNumber: queueIndex === -1 ? null : queueIndex + 1,
      ordersAhead: queueIndex === -1 ? null : queueIndex,
      totalInQueue: activeDocs.length,
      orderItems: String(targetDoc?.orderItems || "").trim() || null,
      selectedForm: String(targetDoc?.selectedForm || "").trim().toLowerCase() || null,
      orderStatus: normalizeQueueStatus(targetDoc?.orderStatus)
    };
  } catch {
    return {
      ok: false,
      channelId: null,
      queueNumber: null,
      ordersAhead: null,
      totalInQueue: 0,
      orderItems: null,
      selectedForm: null,
      orderStatus: null
    };
  }
}

async function ensureSchema(db) {
  if (schemaEnsured || !db) return;

  const existingCollectionsRaw = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingCollections = new Set(existingCollectionsRaw.map((item) => item.name));

  for (const collectionName of Object.keys(REQUIRED_COLLECTION_INDEXES)) {
    if (!existingCollections.has(collectionName)) {
      await db.createCollection(collectionName);
    }

    const collection = db.collection(collectionName);
    const existingIndexesRaw = await collection.indexes();
    const existingIndexes = new Set(existingIndexesRaw.map((index) => index.name));

    if (collectionName === "ticket_queue_entries") {
      const requiredIndexNames = new Set(REQUIRED_COLLECTION_INDEXES[collectionName].map((indexSpec) => indexSpec.name));
      const existingIndexByName = new Map(existingIndexesRaw.map((index) => [String(index?.name || "").trim(), index]));

      for (const index of existingIndexesRaw) {
        const indexName = String(index?.name || "").trim();
        if (!indexName || indexName === "_id_") continue;
        if (requiredIndexNames.has(indexName)) continue;

        await collection.dropIndex(indexName).catch((error) => {
          console.warn(
            `[StateStore] Failed to drop stale index '${collectionName}.${indexName}':`,
            error?.message || error
          );
          return null;
        });
      }

      for (const indexSpec of REQUIRED_COLLECTION_INDEXES[collectionName]) {
        const existingIndex = existingIndexByName.get(indexSpec.name);
        if (!existingIndex) continue;

        const existingKey = JSON.stringify(existingIndex.key || {});
        const requiredKey = JSON.stringify(indexSpec.key || {});
        const existingUnique = Boolean(existingIndex?.unique);
        const requiredUnique = Boolean(indexSpec?.unique);
        if (existingKey === requiredKey && existingUnique === requiredUnique) continue;

        await collection.dropIndex(indexSpec.name).catch((error) => {
          console.warn(
            `[StateStore] Failed to replace mismatched index '${collectionName}.${indexSpec.name}':`,
            error?.message || error
          );
          return null;
        });
        existingIndexes.delete(indexSpec.name);
      }
    }

    for (const indexSpec of REQUIRED_COLLECTION_INDEXES[collectionName]) {
      if (existingIndexes.has(indexSpec.name)) continue;
      await collection.createIndex(indexSpec.key, { name: indexSpec.name });
    }
  }

  schemaEnsured = true;
}

async function connectStateStore() {
  if (mongoDb) return mongoDb;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    const mongoUri = resolveMongoUri();
    if (!mongoUri) {
      return null;
    }

    const attempts = buildMongoConnectAttempts(mongoUri);
    let lastError = null;

    for (const attempt of attempts) {
      let candidateClient = null;
      try {
        candidateClient = new MongoClient(attempt.uri, attempt.options);
        await candidateClient.connect();
        mongoClient = candidateClient;
        break;
      } catch (error) {
        lastError = error;
        if (candidateClient) {
          await candidateClient.close().catch(() => null);
        }
      }
    }

    if (!mongoClient) {
      const errorMessage = lastError?.message || lastError || "unknown error";
      console.error("[StateStore] MongoDB connection failed:", errorMessage);
      if (MONGODB_TLS_ERROR_PATTERN.test(String(errorMessage || ""))) {
        console.warn(
          "[StateStore] TLS handshake failed. If needed, set MONGODB_TLS_INSECURE=true to test with relaxed TLS checks."
        );
      }

      mongoDb = null;
      schemaEnsured = false;
      return null;
    }

    try {

      const dbName = String(process.env.MONGODB_DB_NAME || DEFAULT_DB_NAME).trim() || DEFAULT_DB_NAME;
      mongoDb = mongoClient.db(dbName);
      await ensureSchema(mongoDb);

      console.log(`[StateStore] Connected to MongoDB database '${dbName}'.`);
      return mongoDb;
    } catch (error) {
      console.error("[StateStore] MongoDB connection failed:", error?.message || error);
      mongoDb = null;
      if (mongoClient) {
        await mongoClient.close().catch(() => null);
        mongoClient = null;
      }
      schemaEnsured = false;
      return null;
    }
  })();

  const connectedDb = await connectPromise;
  connectPromise = null;
  return connectedDb;
}

async function getCollection(name) {
  const db = await connectStateStore();
  if (!db) return null;
  return db.collection(name);
}

async function loadCountingStateMap() {
  const collection = await getCollection("counting_states");
  if (!collection) return new Map();

  try {
    const docs = await collection.find({}).toArray();
    const output = new Map();

    for (const doc of docs) {
      const channelId = String(doc?._id || "").trim();
      if (!channelId) continue;

      const nextNumber = Number.parseInt(doc?.nextNumber, 10);
      if (!Number.isSafeInteger(nextNumber) || nextNumber < 1) continue;

      const lastUserId =
        typeof doc?.lastUserId === "string" && doc.lastUserId.trim().length > 0
          ? doc.lastUserId.trim()
          : null;

      output.set(channelId, { nextNumber, lastUserId });
    }

    return output;
  } catch (error) {
    console.warn("[StateStore] Failed to load counting states:", error?.message || error);
    return new Map();
  }
}

async function hasStartupNoticeBeenSent(noticeKey) {
  const key = String(noticeKey || "").trim();
  if (!key) return null;

  const collection = await getCollection("startup_notices");
  if (!collection) return null;

  try {
    const doc = await collection.findOne({ _id: key });
    return Boolean(doc?._id);
  } catch {
    return null;
  }
}

async function markStartupNoticeSent(noticeKey, metadata = null) {
  const key = String(noticeKey || "").trim();
  if (!key) return false;

  const collection = await getCollection("startup_notices");
  if (!collection) return false;

  const extra = metadata && typeof metadata === "object" ? metadata : {};

  try {
    await collection.updateOne(
      { _id: key },
      {
        $set: {
          ...extra,
          updatedAt: new Date()
        },
        $setOnInsert: {
          createdAt: new Date()
        }
      },
      { upsert: true }
    );
    return true;
  } catch {
    return false;
  }
}

function normalizeStickyButtons(rawButtons) {
  if (!Array.isArray(rawButtons)) return [];

  return rawButtons
    .map((button) => ({
      id: String(button?.id || "").trim(),
      label: String(button?.label || "").trim(),
      url: String(button?.url || "").trim(),
      emoji: String(button?.emoji || "").trim()
    }))
    .filter((button) => button.id && button.label && button.url);
}

function normalizeStickyMode(rawMode) {
  return String(rawMode || "").trim().toLowerCase() === "embed" ? "embed" : "raw";
}

function normalizeStickySource(rawSource) {
  return String(rawSource || "").trim().toLowerCase() === "slash" ? "slash" : "legacy";
}

function normalizeStickyMedia(rawMedia) {
  if (!rawMedia || typeof rawMedia !== "object") return null;

  const filename = String(rawMedia.filename || "").trim().slice(0, 200);
  const contentType = String(rawMedia.contentType || "").trim().toLowerCase().slice(0, 100);
  const data = String(rawMedia.data || "").trim();
  if (!filename || !data || !/^[a-zA-Z0-9+/]+={0,2}$/.test(data)) return null;

  const byteLength = Buffer.byteLength(data, "base64");
  if (!byteLength || byteLength > MAX_IMAGE_BYTES) return null;

  return { filename, contentType, data };
}

async function loadStickyMessagesByGuild() {
  const collection = await getCollection("sticky_messages");
  if (!collection) return new Map();

  try {
    const docs = await collection.find({}).toArray();
    const grouped = new Map();

    for (const doc of docs) {
      const guildId = String(doc?.guildId || "").trim();
      const channelId = String(doc?.channelId || "").trim();
      const content = String(doc?.content || "");
      if (!guildId || !channelId || !content) continue;

      if (!grouped.has(guildId)) {
        grouped.set(guildId, new Map());
      }

      grouped.get(guildId).set(channelId, {
        guildId,
        channelId,
        content,
        mode: normalizeStickyMode(doc?.mode),
        messageId: String(doc?.messageId || "").trim() || null,
        buttons: normalizeStickyButtons(doc?.buttons),
        pingRoles: typeof doc?.pingRoles === "boolean" ? doc.pingRoles : null,
        source: normalizeStickySource(doc?.source),
        createdByUserId: String(doc?.createdByUserId || "").trim() || null,
        media: normalizeStickyMedia(doc?.media)
      });
    }

    return grouped;
  } catch (error) {
    console.warn("[StateStore] Failed to load sticky messages:", error?.message || error);
    return new Map();
  }
}

async function upsertStickyMessage(config) {
  const collection = await getCollection("sticky_messages");
  if (!collection) return false;

  const guildId = String(config?.guildId || "").trim();
  const channelId = String(config?.channelId || "").trim();
  const content = String(config?.content || "");
  if (!guildId || !channelId || !content) return false;

  try {
    await collection.updateOne(
      { _id: `${guildId}:${channelId}` },
      {
        $set: {
          guildId,
          channelId,
          content,
          mode: normalizeStickyMode(config?.mode),
          messageId: String(config?.messageId || "").trim() || null,
          buttons: normalizeStickyButtons(config?.buttons),
          pingRoles: typeof config?.pingRoles === "boolean" ? config.pingRoles : null,
          source: normalizeStickySource(config?.source),
          createdByUserId: String(config?.createdByUserId || "").trim() || null,
          media: normalizeStickyMedia(config?.media),
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
    return true;
  } catch (error) {
    console.warn("[StateStore] Failed to save sticky message:", error?.message || error);
    return false;
  }
}

async function loadTicketQueueEntriesByGuild(guildId) {
  const guildKey = String(guildId || "").trim();
  if (!guildKey) return [];

  const collection = await getCollection("ticket_queue_entries");
  if (!collection) return [];

  try {
    const docs = await collection
      .find(
        { guildId: guildKey, isStartedQueueEntry: true },
        {
          projection: {
            _id: 1,
            channelId: 1,
            ownerId: 1,
            orderItems: 1,
            paymentMethod: 1,
            total: 1,
            selectedForm: 1,
            orderStatus: 1,
            managerUserId: 1,
            managerTag: 1,
            queuedAtMs: 1,
            createdAt: 1
          }
        }
      )
      .sort({ queuedAtMs: 1, createdAt: 1, _id: 1 })
      .toArray();

    return docs.map((doc) => ({
      channelId: String(doc?.channelId || doc?._id || "").trim() || null,
      ownerId: String(doc?.ownerId || "").trim() || null,
      orderItems: String(doc?.orderItems || "").trim() || null,
      paymentMethod: String(doc?.paymentMethod || "").trim() || null,
      total: String(doc?.total || "").trim() || null,
      selectedForm: String(doc?.selectedForm || "").trim().toLowerCase() || null,
      orderStatus: String(doc?.orderStatus || "").trim().toLowerCase() || null,
      managerUserId: String(doc?.managerUserId || "").trim() || null,
      managerTag: String(doc?.managerTag || "").trim() || null,
      queuedAtMs: Number.parseInt(doc?.queuedAtMs, 10) || 0
    }));
  } catch {
    return [];
  }
}

async function loadTicketQueueEntry(channelId) {
  const channelKey = String(channelId || "").trim();
  if (!channelKey) return null;

  const collection = await getCollection("ticket_queue_entries");
  if (!collection) return null;

  try {
    const doc = await collection.findOne(
      { _id: channelKey },
      {
        projection: {
          _id: 1,
          channelId: 1,
          ownerId: 1,
          orderItems: 1,
          paymentMethod: 1,
          total: 1,
          selectedForm: 1,
          orderStatus: 1,
          managerUserId: 1,
          managerTag: 1,
          queuedAtMs: 1,
          createdAt: 1
        }
      }
    );

    if (!doc) return null;

    return {
      channelId: String(doc?.channelId || doc?._id || "").trim() || null,
      ownerId: String(doc?.ownerId || "").trim() || null,
      orderItems: String(doc?.orderItems || "").trim() || null,
      paymentMethod: String(doc?.paymentMethod || "").trim() || null,
      total: String(doc?.total || "").trim() || null,
      selectedForm: String(doc?.selectedForm || "").trim().toLowerCase() || null,
      orderStatus: String(doc?.orderStatus || "").trim().toLowerCase() || null,
      managerUserId: String(doc?.managerUserId || "").trim() || null,
      managerTag: String(doc?.managerTag || "").trim() || null,
      queuedAtMs: Number.parseInt(doc?.queuedAtMs, 10) || 0
    };
  } catch {
    return null;
  }
}

function normalizeStockConfigDoc(rawDoc) {
  const guildId = String(rawDoc?.guildId || rawDoc?._id || "").trim();
  if (!guildId) return null;

  const robuxText = String(rawDoc?.robuxText || "").trim();
  const updatedByUserId = String(rawDoc?.updatedByUserId || "").trim() || null;
  const updatedAtMs =
    Number(rawDoc?.updatedAtMs) > 0
      ? Number(rawDoc.updatedAtMs)
      : rawDoc?.updatedAt instanceof Date
        ? rawDoc.updatedAt.getTime()
        : 0;

  return {
    guildId,
    robuxText,
    updatedByUserId,
    updatedAtMs
  };
}

function buildDefaultStockConfig(guildId) {
  const guildKey = String(guildId || "").trim();
  return {
    guildId: guildKey,
    robuxText: "",
    updatedByUserId: null,
    updatedAtMs: 0
  };
}

async function getGuildStockConfig(guildId) {
  const guildKey = String(guildId || "").trim();
  if (!guildKey) return buildDefaultStockConfig(guildKey);

  const collection = await getCollection("stock_configs");
  if (!collection) return buildDefaultStockConfig(guildKey);

  try {
    const doc = await collection.findOne({ _id: guildKey });
    return normalizeStockConfigDoc(doc) || buildDefaultStockConfig(guildKey);
  } catch (error) {
    console.warn("[StateStore] Failed to load stock config:", error?.message || error);
    return buildDefaultStockConfig(guildKey);
  }
}

async function upsertGuildStockConfig(config) {
  const collection = await getCollection("stock_configs");
  if (!collection) return null;

  const normalized = normalizeStockConfigDoc(config);
  if (!normalized) return null;

  try {
    await collection.updateOne(
      { _id: normalized.guildId },
      {
        $set: {
          guildId: normalized.guildId,
          robuxText: normalized.robuxText,
          updatedByUserId: normalized.updatedByUserId,
          updatedAtMs: normalized.updatedAtMs,
          updatedAt: new Date(normalized.updatedAtMs || Date.now())
        }
      },
      { upsert: true }
    );

    return normalized;
  } catch (error) {
    console.warn("[StateStore] Failed to save stock config:", error?.message || error);
    return null;
  }
}

function normalizeTicketStatusCreatorMap(rawValue) {
  const normalized = {};
  if (!rawValue || typeof rawValue !== "object") return normalized;

  for (const [key, value] of Object.entries(rawValue)) {
    const creatorKey = String(key || "").trim();
    if (!creatorKey) continue;

    normalized[creatorKey] = {
      status: String(value?.status || "").trim() || null
    };
  }

  return normalized;
}

function normalizeTicketTypeStatusMap(rawValue) {
  const normalized = {};
  if (!rawValue || typeof rawValue !== "object") return normalized;

  for (const [key, value] of Object.entries(rawValue)) {
    const ticketTypeKey = String(key || "").trim().toLowerCase();
    if (!ticketTypeKey) continue;
    normalized[ticketTypeKey] = value !== false;
  }

  return normalized;
}

function normalizeTicketStatusPanelDoc(rawDoc) {
  const guildId = String(rawDoc?.guildId || "").trim();
  if (!guildId) return null;

  const channelId = String(rawDoc?.channelId || "").trim() || null;
  const scheduleMessageId = String(rawDoc?.scheduleMessageId || "").trim() || null;
  const statusMessageId = String(rawDoc?.statusMessageId || "").trim() || null;
  const ticketsOpen = rawDoc?.ticketsOpen !== false;
  const creatorStatuses = normalizeTicketStatusCreatorMap(rawDoc?.creatorStatuses);
  const ticketTypeStates = normalizeTicketTypeStatusMap(rawDoc?.ticketTypeStates);
  const updatedAtMs =
    Number(rawDoc?.updatedAtMs) > 0
      ? Number(rawDoc.updatedAtMs)
      : rawDoc?.updatedAt instanceof Date
        ? rawDoc.updatedAt.getTime()
        : Date.now();

  return {
    guildId,
    channelId,
    scheduleMessageId,
    statusMessageId,
    ticketsOpen,
    creatorStatuses,
    ticketTypeStates,
    updatedAtMs
  };
}

async function getTicketStatusPanelState(guildId) {
  const guildKey = String(guildId || "").trim();
  if (!guildKey) return null;

  const collection = await getCollection("ticket_status_panels");
  if (!collection) return null;

  try {
    const doc = await collection.findOne({ _id: guildKey });
    return normalizeTicketStatusPanelDoc(doc);
  } catch (error) {
    console.warn("[StateStore] Failed to load ticket status panel state:", error?.message || error);
    return null;
  }
}

async function upsertTicketStatusPanelState(config) {
  const collection = await getCollection("ticket_status_panels");
  if (!collection) return null;

  const normalized = normalizeTicketStatusPanelDoc(config);
  if (!normalized) return null;

  try {
    await collection.updateOne(
      { _id: normalized.guildId },
      {
        $set: {
          guildId: normalized.guildId,
          channelId: normalized.channelId,
          scheduleMessageId: normalized.scheduleMessageId,
          statusMessageId: normalized.statusMessageId,
          ticketsOpen: normalized.ticketsOpen,
          creatorStatuses: normalized.creatorStatuses,
          ticketTypeStates: normalized.ticketTypeStates,
          updatedAtMs: normalized.updatedAtMs,
          updatedAt: new Date(normalized.updatedAtMs)
        }
      },
      { upsert: true }
    );

    return normalized;
  } catch (error) {
    console.warn("[StateStore] Failed to save ticket status panel state:", error?.message || error);
    return null;
  }
}

async function loadTicketAccessRoleConfigsByGuild() {
  const collection = await getCollection("ticket_access_roles");
  if (!collection) return new Map();

  try {
    const docs = await collection.find({}).toArray();
    const configs = new Map();
    for (const doc of docs) {
      const normalized = normalizeTicketAccessRoleConfig(doc);
      if (normalized) configs.set(normalized.guildId, normalized);
    }
    return configs;
  } catch (error) {
    console.warn("[StateStore] Failed to load ticket access roles:", error?.message || error);
    return new Map();
  }
}

async function upsertTicketAccessRoleConfig(config) {
  const collection = await getCollection("ticket_access_roles");
  if (!collection) return null;

  const normalized = normalizeTicketAccessRoleConfig({
    ...config,
    updatedAtMs: Date.now()
  });
  if (!normalized) return null;

  try {
    await collection.updateOne(
      { _id: normalized.guildId },
      {
        $set: {
          ...normalized,
          updatedAt: new Date(normalized.updatedAtMs)
        }
      },
      { upsert: true }
    );
    return normalized;
  } catch (error) {
    console.warn("[StateStore] Failed to save ticket access roles:", error?.message || error);
    return null;
  }
}

function normalizeThreadTicketConfigDoc(rawDoc) {
  const guildId = String(rawDoc?.guildId || "").trim();
  if (!guildId) return null;

  const panelChannelId = String(rawDoc?.panelChannelId || "").trim() || null;
  const threadParentChannelId = String(rawDoc?.threadParentChannelId || "").trim() || null;
  const transcriptChannelId = String(rawDoc?.transcriptChannelId || "").trim() || null;
  const helperUserId = String(rawDoc?.helperUserId || "").trim() || null;
  const complianceRoleId = String(rawDoc?.complianceRoleId || "").trim() || null;
  const supportRoleIds = normalizeThreadTicketRoleIds(rawDoc?.supportRoleIds);
  const updatedAtMs =
    Number(rawDoc?.updatedAtMs) > 0
      ? Number(rawDoc.updatedAtMs)
      : rawDoc?.updatedAt instanceof Date
        ? rawDoc.updatedAt.getTime()
        : Date.now();

  return {
    guildId,
    panelChannelId,
    threadParentChannelId,
    transcriptChannelId,
    helperUserId,
    complianceRoleId,
    supportRoleIds,
    updatedAtMs
  };
}

async function loadThreadTicketConfigsByGuild() {
  const collection = await getCollection("thread_ticket_configs");
  if (!collection) return new Map();

  try {
    const docs = await collection.find({}).toArray();
    const grouped = new Map();

    for (const doc of docs) {
      const normalized = normalizeThreadTicketConfigDoc(doc);
      if (!normalized) continue;
      grouped.set(normalized.guildId, normalized);
    }

    return grouped;
  } catch (error) {
    console.warn("[StateStore] Failed to load thread ticket configs:", error?.message || error);
    return new Map();
  }
}

async function upsertThreadTicketConfig(config) {
  const collection = await getCollection("thread_ticket_configs");
  if (!collection) return null;

  const normalized = normalizeThreadTicketConfigDoc(config);
  if (!normalized) return null;

  try {
    await collection.updateOne(
      { _id: normalized.guildId },
      {
        $set: {
          guildId: normalized.guildId,
          panelChannelId: normalized.panelChannelId,
          threadParentChannelId: normalized.threadParentChannelId,
          transcriptChannelId: normalized.transcriptChannelId,
          helperUserId: normalized.helperUserId,
          complianceRoleId: normalized.complianceRoleId,
          supportRoleIds: normalized.supportRoleIds,
          updatedAtMs: normalized.updatedAtMs,
          updatedAt: new Date(normalized.updatedAtMs)
        }
      },
      { upsert: true }
    );

    return normalized;
  } catch (error) {
    console.warn("[StateStore] Failed to save thread ticket config:", error?.message || error);
    return null;
  }
}

async function deleteStickyMessage(guildId, channelId) {
  const collection = await getCollection("sticky_messages");
  if (!collection) return false;

  const guildKey = String(guildId || "").trim();
  const channelKey = String(channelId || "").trim();
  if (!guildKey || !channelKey) return false;

  try {
    const result = await collection.deleteOne({ _id: `${guildKey}:${channelKey}` });
    return Boolean(result?.deletedCount);
  } catch (error) {
    console.warn("[StateStore] Failed to delete sticky message:", error?.message || error);
    return false;
  }
}

async function loadAutoResponsesByGuild() {
  const collection = await getCollection("auto_responses");
  if (!collection) return new Map();

  try {
    const docs = await collection.find({}).toArray();
    const grouped = new Map();

    for (const doc of docs) {
      const normalized = normalizeAutoResponseConfig(doc);
      const { guildId, triggerLower, trigger, response } = normalized;
      if (!guildId || !triggerLower || !trigger || !response) continue;

      if (!grouped.has(guildId)) {
        grouped.set(guildId, new Map());
      }

      grouped.get(guildId).set(triggerLower, normalized);
    }

    return grouped;
  } catch (error) {
    console.warn("[StateStore] Failed to load autoresponse rules:", error?.message || error);
    return new Map();
  }
}

async function upsertAutoResponse(guildId, triggerMessageOrConfig, responseMessage) {
  const collection = await getCollection("auto_responses");
  if (!collection) return null;

  const guildKey = String(guildId || "").trim();
  const rawConfig =
    triggerMessageOrConfig && typeof triggerMessageOrConfig === "object"
      ? { ...triggerMessageOrConfig, guildId: guildKey }
      : {
          guildId: guildKey,
          trigger: triggerMessageOrConfig,
          response: responseMessage,
          source: "legacy"
        };
  const normalized = normalizeAutoResponseConfig(rawConfig);
  const { trigger, triggerLower, response } = normalized;

  if (!guildKey || !trigger || !triggerLower || !response) return null;

  try {
    await collection.updateOne(
      { _id: `${guildKey}:${triggerLower}` },
      {
        $set: {
          ...normalized,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );

    return normalized;
  } catch (error) {
    console.warn("[StateStore] Failed to save autoresponse rule:", error?.message || error);
    return null;
  }
}

async function deleteAutoResponse(guildId, triggerMessage) {
  const collection = await getCollection("auto_responses");
  if (!collection) return false;

  const guildKey = String(guildId || "").trim();
  const triggerLower = normalizeAutoResponseTrigger(triggerMessage);
  if (!guildKey || !triggerLower) return false;

  try {
    const result = await collection.deleteOne({ _id: `${guildKey}:${triggerLower}` });
    return Boolean(result?.deletedCount);
  } catch (error) {
    console.warn("[StateStore] Failed to delete autoresponse rule:", error?.message || error);
    return false;
  }
}

async function deleteAutoResponsesByGuild(guildId) {
  const collection = await getCollection("auto_responses");
  if (!collection) return null;

  const guildKey = String(guildId || "").trim();
  if (!guildKey) return null;

  try {
    const result = await collection.deleteMany({ guildId: guildKey });
    return Number(result?.deletedCount || 0);
  } catch (error) {
    console.warn("[StateStore] Failed to clear autoresponse rules:", error?.message || error);
    return null;
  }
}

function buildDefaultAutomodEscalationState(guildId, userId) {
  return {
    guildId: String(guildId || "").trim(),
    userId: String(userId || "").trim(),
    violationCount: 0,
    lastViolationAtMs: 0,
    lastAction: null,
    timeoutEndsAtMs: 0,
    timedOutAtMs: 0,
    bannedAtMs: 0,
    updatedAtMs: 0
  };
}

function normalizeAutomodEscalationState(rawDoc) {
  const guildId = String(rawDoc?.guildId || "").trim();
  const userId = String(rawDoc?.userId || "").trim();
  if (!guildId || !userId) return null;

  const defaultState = buildDefaultAutomodEscalationState(guildId, userId);
  const violationCount = Math.max(0, Number.parseInt(rawDoc?.violationCount, 10) || 0);
  const lastViolationAtMs = Math.max(0, Number.parseInt(rawDoc?.lastViolationAtMs, 10) || 0);
  const timeoutEndsAtMs = Math.max(0, Number.parseInt(rawDoc?.timeoutEndsAtMs, 10) || 0);
  const timedOutAtMs = Math.max(0, Number.parseInt(rawDoc?.timedOutAtMs, 10) || 0);
  const bannedAtMs = Math.max(0, Number.parseInt(rawDoc?.bannedAtMs, 10) || 0);
  const updatedAtMs = Math.max(
    0,
    Number.parseInt(rawDoc?.updatedAtMs, 10) ||
      (rawDoc?.updatedAt instanceof Date ? rawDoc.updatedAt.getTime() : 0)
  );
  const lastAction = String(rawDoc?.lastAction || "").trim() || null;

  return {
    ...defaultState,
    violationCount,
    lastViolationAtMs,
    lastAction,
    timeoutEndsAtMs,
    timedOutAtMs,
    bannedAtMs,
    updatedAtMs
  };
}

async function getAutomodEscalationState(guildId, userId) {
  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  if (!guildKey || !userKey) return buildDefaultAutomodEscalationState(guildKey, userKey);

  const fallbackKey = `${guildKey}:${userKey}`;
  const collection = await getCollection("automod_escalations");
  if (!collection) {
    return automodEscalationFallback.get(fallbackKey) || buildDefaultAutomodEscalationState(guildKey, userKey);
  }

  try {
    const doc = await collection.findOne({ _id: fallbackKey });
    return normalizeAutomodEscalationState(doc) || buildDefaultAutomodEscalationState(guildKey, userKey);
  } catch (error) {
    console.warn("[StateStore] Failed to load automod escalation state:", error?.message || error);
    return automodEscalationFallback.get(fallbackKey) || buildDefaultAutomodEscalationState(guildKey, userKey);
  }
}

async function upsertAutomodEscalationState(state) {
  const normalized = normalizeAutomodEscalationState(state);
  if (!normalized) return null;

  const fallbackKey = `${normalized.guildId}:${normalized.userId}`;
  const nextState = {
    ...normalized,
    updatedAtMs: normalized.updatedAtMs > 0 ? normalized.updatedAtMs : Date.now()
  };

  const collection = await getCollection("automod_escalations");
  if (!collection) {
    automodEscalationFallback.set(fallbackKey, nextState);
    return nextState;
  }

  try {
    await collection.updateOne(
      { _id: fallbackKey },
      {
        $set: {
          guildId: nextState.guildId,
          userId: nextState.userId,
          violationCount: nextState.violationCount,
          lastViolationAtMs: nextState.lastViolationAtMs,
          lastAction: nextState.lastAction,
          timeoutEndsAtMs: nextState.timeoutEndsAtMs,
          timedOutAtMs: nextState.timedOutAtMs,
          bannedAtMs: nextState.bannedAtMs,
          updatedAtMs: nextState.updatedAtMs,
          updatedAt: new Date(nextState.updatedAtMs)
        }
      },
      { upsert: true }
    );

    automodEscalationFallback.set(fallbackKey, nextState);
    return nextState;
  } catch (error) {
    console.warn("[StateStore] Failed to save automod escalation state:", error?.message || error);
    automodEscalationFallback.set(fallbackKey, nextState);
    return nextState;
  }
}

const LEVEL_XP_MILESTONES = [0, 100, 250, 500];
const XP_GAIN_MIN = 5;
const XP_GAIN_MAX = 15;
const XP_COOLDOWN_MIN_MS = 30 * 1000;
const XP_COOLDOWN_MAX_MS = 60 * 1000;
const STREAK_RESET_MS = 24 * 60 * 60 * 1000;

function randomIntInclusive(min, max) {
  const safeMin = Number.isFinite(min) ? Math.floor(min) : 0;
  const safeMax = Number.isFinite(max) ? Math.floor(max) : safeMin;
  if (safeMax <= safeMin) return safeMin;
  return safeMin + Math.floor(Math.random() * (safeMax - safeMin + 1));
}

function getUtcDayKey(timestampMs) {
  const date = new Date(Number.isFinite(timestampMs) ? timestampMs : 0);
  return `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
}

function normalizeMessageFingerprint(content) {
  return String(content || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(content) {
  const normalized = String(content || "").trim();
  if (!normalized) return 0;
  return normalized.split(/\s+/).filter(Boolean).length;
}

function getXpRequiredForLevel(level) {
  const safeLevel = Math.max(1, Number.parseInt(level, 10) || 1);
  if (safeLevel <= LEVEL_XP_MILESTONES.length) {
    return LEVEL_XP_MILESTONES[safeLevel - 1];
  }

  let total = LEVEL_XP_MILESTONES[LEVEL_XP_MILESTONES.length - 1];
  let increment = 250;
  for (let currentLevel = LEVEL_XP_MILESTONES.length + 1; currentLevel <= safeLevel; currentLevel += 1) {
    increment += 100;
    total += increment;
  }
  return total;
}

function getLevelFromXp(totalXp) {
  const safeXp = Math.max(0, Number.parseInt(totalXp, 10) || 0);
  let level = 1;

  while (safeXp >= getXpRequiredForLevel(level + 1)) {
    level += 1;
    if (level > 1000) break;
  }

  return level;
}

function normalizeMessageXpDoc(doc, guildId, userId) {
  const safeXp = Math.max(0, Number.parseInt(doc?.xp, 10) || 0);
  const derivedLevel = getLevelFromXp(safeXp);
  const storedLevel = Math.max(1, Number.parseInt(doc?.level, 10) || 0);

  return {
    guildId: String(doc?.guildId || guildId || "").trim(),
    userId: String(doc?.userId || userId || "").trim(),
    xp: safeXp,
    messageCount: Math.max(0, Number.parseInt(doc?.messageCount, 10) || 0),
    level: Math.max(storedLevel, derivedLevel),
    streakCount: Math.max(0, Number.parseInt(doc?.streakCount, 10) || 0),
    lastStreakAtMs: Math.max(0, Number.parseInt(doc?.lastStreakAtMs, 10) || 0),
    lastXpAtMs: Math.max(0, Number.parseInt(doc?.lastXpAtMs, 10) || 0),
    nextXpEligibleAtMs: Math.max(0, Number.parseInt(doc?.nextXpEligibleAtMs, 10) || 0),
    lastMessageAtMs: Math.max(0, Number.parseInt(doc?.lastMessageAtMs, 10) || 0),
    lastMessageFingerprint: String(doc?.lastMessageFingerprint || "").trim(),
    createdAtMs:
      doc?.createdAt instanceof Date
        ? doc.createdAt.getTime()
        : Math.max(0, Number.parseInt(doc?.createdAtMs, 10) || 0)
  };
}

function buildLevelProgress(totalXp) {
  const level = getLevelFromXp(totalXp);
  const currentLevelXpFloor = getXpRequiredForLevel(level);
  const nextLevel = level + 1;
  const nextLevelXpFloor = getXpRequiredForLevel(nextLevel);
  const xpIntoLevel = Math.max(0, totalXp - currentLevelXpFloor);
  const xpForNextLevel = Math.max(1, nextLevelXpFloor - currentLevelXpFloor);

  return {
    level,
    nextLevel,
    currentLevelXpFloor,
    nextLevelXpFloor,
    xpIntoLevel,
    xpForNextLevel
  };
}

function buildActivityDateKey(nowMs) {
  const date = new Date(Number.isFinite(nowMs) ? nowMs : Date.now());
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildRecentActivityDateKeys(nowMs, dayCount = 7) {
  const safeDayCount = Math.max(1, Number.parseInt(dayCount, 10) || 1);
  const baseDate = new Date(Number.isFinite(nowMs) ? nowMs : Date.now());
  const keys = [];

  for (let offset = 0; offset < safeDayCount; offset += 1) {
    const dayDate = new Date(
      Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate() - offset)
    );
    keys.push(buildActivityDateKey(dayDate.getTime()));
  }

  return keys;
}

function getMessageXpCacheKey(guildId, userId) {
  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  return guildKey && userKey ? `${guildKey}:${userKey}` : "";
}

function getCachedMessageXpDoc(guildId, userId) {
  const cacheKey = getMessageXpCacheKey(guildId, userId);
  if (!cacheKey) return null;
  return messageXpRuntimeCache.get(cacheKey) || null;
}

function setCachedMessageXpDoc(doc, guildId, userId) {
  const cacheKey = getMessageXpCacheKey(guildId, userId);
  if (!cacheKey) return null;
  const normalized = normalizeMessageXpDoc(doc, guildId, userId);
  messageXpRuntimeCache.set(cacheKey, normalized);
  return normalized;
}

function runMessageXpTask(cacheKey, task) {
  const previousTask = messageXpTaskQueue.get(cacheKey) || Promise.resolve();
  const nextTask = previousTask.catch(() => null).then(task);
  let trackedTask = null;
  trackedTask = nextTask.finally(() => {
    if (messageXpTaskQueue.get(cacheKey) === trackedTask) {
      messageXpTaskQueue.delete(cacheKey);
    }
  });
  messageXpTaskQueue.set(cacheKey, trackedTask);
  return nextTask;
}

async function flushDailyMessageActivityQueue() {
  if (dailyMessageActivityFlushTimer) {
    clearTimeout(dailyMessageActivityFlushTimer);
    dailyMessageActivityFlushTimer = null;
  }

  if (dailyMessageActivityPending.size === 0) return true;

  const collection = await getCollection("message_activity_daily");
  if (!collection) return false;

  const batch = Array.from(dailyMessageActivityPending.values());
  dailyMessageActivityPending.clear();

  try {
    await collection.bulkWrite(
      batch.map((entry) => ({
        updateOne: {
          filter: { _id: entry.documentId },
          update: {
            $setOnInsert: {
              _id: entry.documentId,
              guildId: entry.guildId,
              userId: entry.userId,
              dateKey: entry.dateKey,
              createdAtMs: entry.createdAtMs,
              createdAt: new Date(entry.createdAtMs)
            },
            $set: {
              updatedAtMs: entry.updatedAtMs,
              updatedAt: new Date(entry.updatedAtMs)
            },
            $inc: {
              messageCount: entry.messageCount
            }
          },
          upsert: true
        }
      })),
      { ordered: false }
    );
    return true;
  } catch (error) {
    console.warn("[StateStore] Failed to flush daily message activity:", error?.message || error);
    for (const entry of batch) {
      const existing = dailyMessageActivityPending.get(entry.documentId);
      if (existing) {
        existing.messageCount += entry.messageCount;
        existing.updatedAtMs = Math.max(existing.updatedAtMs, entry.updatedAtMs);
        continue;
      }
      dailyMessageActivityPending.set(entry.documentId, entry);
    }
    if (!dailyMessageActivityFlushTimer) {
      dailyMessageActivityFlushTimer = setTimeout(() => {
        flushDailyMessageActivityQueue().catch(() => null);
      }, DAILY_MESSAGE_ACTIVITY_FLUSH_INTERVAL_MS);
      dailyMessageActivityFlushTimer.unref?.();
    }
    return false;
  }
}

function queueDailyMessageActivityIncrement(guildId, userId, nowMs = Date.now(), messageAmount = 1) {
  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  const safeAmount = Number.isFinite(messageAmount) ? Math.max(0, Math.floor(messageAmount)) : 0;
  const safeNowMs = Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now();
  if (!guildKey || !userKey || safeAmount <= 0) return false;

  const dateKey = buildActivityDateKey(safeNowMs);
  const documentId = `${guildKey}:${userKey}:${dateKey}`;
  const existing = dailyMessageActivityPending.get(documentId);

  if (existing) {
    existing.messageCount += safeAmount;
    existing.updatedAtMs = safeNowMs;
  } else {
    dailyMessageActivityPending.set(documentId, {
      documentId,
      guildId: guildKey,
      userId: userKey,
      dateKey,
      messageCount: safeAmount,
      createdAtMs: safeNowMs,
      updatedAtMs: safeNowMs
    });
  }

  if (dailyMessageActivityPending.size >= DAILY_MESSAGE_ACTIVITY_BATCH_TRIGGER) {
    flushDailyMessageActivityQueue().catch(() => null);
    return true;
  }

  if (!dailyMessageActivityFlushTimer) {
    dailyMessageActivityFlushTimer = setTimeout(() => {
      flushDailyMessageActivityQueue().catch(() => null);
    }, DAILY_MESSAGE_ACTIVITY_FLUSH_INTERVAL_MS);
    dailyMessageActivityFlushTimer.unref?.();
  }

  return true;
}

function getPendingDailyMessageActivityEntries(guildId, userId, dateKeys) {
  const guildKey = String(guildId || "").trim();
  const userKey = userId ? String(userId || "").trim() : "";
  const allowedDateKeys = new Set(Array.isArray(dateKeys) ? dateKeys.map((value) => String(value || "")) : []);
  const entries = [];

  for (const entry of dailyMessageActivityPending.values()) {
    if (entry.guildId !== guildKey) continue;
    if (allowedDateKeys.size && !allowedDateKeys.has(entry.dateKey)) continue;
    if (userKey && entry.userId !== userKey) continue;
    entries.push({ ...entry });
  }

  return entries;
}

function computeNextStreak(lastStreakAtMs, currentStreak, nowMs) {
  const safeLast = Math.max(0, Number.parseInt(lastStreakAtMs, 10) || 0);
  const safeCurrent = Math.max(0, Number.parseInt(currentStreak, 10) || 0);
  if (!safeLast) {
    return {
      streakCount: 1,
      lastStreakAtMs: nowMs,
      streakAdvanced: true,
      streakOngoing: false,
      streakReset: false
    };
  }

  const elapsed = nowMs - safeLast;
  if (elapsed > STREAK_RESET_MS) {
    return {
      streakCount: 1,
      lastStreakAtMs: nowMs,
      streakAdvanced: safeCurrent !== 1,
      streakOngoing: false,
      streakReset: true
    };
  }

  const sameDay = getUtcDayKey(safeLast) === getUtcDayKey(nowMs);
  if (sameDay) {
    return {
      streakCount: Math.max(1, safeCurrent || 1),
      lastStreakAtMs: safeLast,
      streakAdvanced: false,
      streakOngoing: false,
      streakReset: false
    };
  }

  return {
    streakCount: Math.max(1, safeCurrent || 1) + 1,
    lastStreakAtMs: nowMs,
    streakAdvanced: true,
    streakOngoing: true,
    streakReset: false
  };
}

function calculateMessageXpGain({ content, isActiveChannel = false, previousMessageAtMs = 0, nowMs }) {
  const wordCount = countWords(content);
  if (wordCount < 5) {
    return { awardedXp: 0, blockedReason: "too_short", wordCount };
  }

  let awardedXp = randomIntInclusive(XP_GAIN_MIN, XP_GAIN_MAX);
  const length = String(content || "").length;

  if (wordCount >= 12 || length >= 60) {
    awardedXp += 2;
  }
  if (wordCount >= 20 || length >= 120) {
    awardedXp += 2;
  }
  if (isActiveChannel) {
    awardedXp += 3;
  }

  if (previousMessageAtMs > 0 && nowMs - previousMessageAtMs < 12 * 1000) {
    awardedXp = Math.max(1, Math.floor(awardedXp * 0.6));
  }

  return { awardedXp: Math.max(1, awardedXp), blockedReason: null, wordCount };
}

async function awardUserMessageXp(guildId, userId, options = {}) {
  const collection = await getCollection("message_xp");
  if (!collection) return null;

  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  if (!guildKey || !userKey) return null;

  const nowMs = Number.isFinite(options.nowMs) ? Math.floor(options.nowMs) : Date.now();
  const content = String(options.messageContent || "");
  const normalizedFingerprint = normalizeMessageFingerprint(content);
  const isActiveChannel = options.isActiveChannel === true;
  const rawXpMultiplier = Number(options.xpMultiplier);
  const xpMultiplier = Number.isFinite(rawXpMultiplier) && rawXpMultiplier > 0 ? rawXpMultiplier : 1;
  const cacheKey = getMessageXpCacheKey(guildKey, userKey);

  return runMessageXpTask(cacheKey, async () => {
    try {
      const cached = getCachedMessageXpDoc(guildKey, userKey);
      const existing = cached || (await collection.findOne({ _id: cacheKey }));
      const current = cached || normalizeMessageXpDoc(existing, guildKey, userKey);
      const previousLevel = current.level;

      const nextStreak = computeNextStreak(current.lastStreakAtMs, current.streakCount, nowMs);

      let awardedXp = 0;
      let blockedReason = null;

      if (!normalizedFingerprint) {
        blockedReason = "empty";
      } else if (normalizedFingerprint === current.lastMessageFingerprint) {
        blockedReason = "repeat";
      } else if (nowMs < current.nextXpEligibleAtMs) {
        blockedReason = "cooldown";
      } else {
        const gainResult = calculateMessageXpGain({
          content,
          isActiveChannel,
          previousMessageAtMs: current.lastMessageAtMs,
          nowMs
        });
        awardedXp = Math.max(0, Math.floor(Number(gainResult.awardedXp || 0) * xpMultiplier));
        blockedReason = gainResult.blockedReason;
      }

      const nextXp = Math.max(0, current.xp + awardedXp);
      const nextLevel = getLevelFromXp(nextXp);

      const cooldownMs = randomIntInclusive(XP_COOLDOWN_MIN_MS, XP_COOLDOWN_MAX_MS);
      const nextPayload = {
        _id: cacheKey,
        guildId: guildKey,
        userId: userKey,
        xp: nextXp,
        messageCount: current.messageCount + 1,
        level: nextLevel,
        streakCount: nextStreak.streakCount,
        lastStreakAtMs: nextStreak.lastStreakAtMs,
        lastXpAtMs: awardedXp > 0 ? nowMs : current.lastXpAtMs,
        nextXpEligibleAtMs: awardedXp > 0 ? nowMs + cooldownMs : current.nextXpEligibleAtMs,
        lastMessageAtMs: nowMs,
        lastMessageFingerprint: normalizedFingerprint,
        createdAtMs: current.createdAtMs || nowMs,
        updatedAtMs: nowMs,
        createdAt: new Date(current.createdAtMs || nowMs),
        updatedAt: new Date(nowMs)
      };

      await collection.updateOne({ _id: nextPayload._id }, { $set: nextPayload }, { upsert: true });
      setCachedMessageXpDoc(nextPayload, guildKey, userKey);
      queueDailyMessageActivityIncrement(guildKey, userKey, nowMs, 1);

      const progress = buildLevelProgress(nextXp);

      return {
        userId: userKey,
        xp: nextXp,
        messageCount: nextPayload.messageCount,
        awardedXp,
        blockedReason,
        level: nextLevel,
        previousLevel,
        leveledUp: nextLevel > previousLevel,
        nextLevel: progress.nextLevel,
        xpIntoLevel: progress.xpIntoLevel,
        xpForNextLevel: progress.xpForNextLevel,
        currentLevelXpFloor: progress.currentLevelXpFloor,
        nextLevelXpFloor: progress.nextLevelXpFloor,
        streakCount: nextStreak.streakCount,
        streakAdvanced: nextStreak.streakAdvanced,
        streakOngoing: nextStreak.streakOngoing,
        streakReset: nextStreak.streakReset,
        nextXpEligibleAtMs: nextPayload.nextXpEligibleAtMs
      };
    } catch (error) {
      console.warn("[StateStore] Failed to award message xp:", error?.message || error);
      return null;
    }
  });
}

async function incrementDailyMessageActivity(guildId, userId, nowMs = Date.now(), messageAmount = 1) {
  const collection = await getCollection("message_activity_daily");
  if (!collection || !guildId || !userId) return false;

  const safeAmount = Number.isFinite(messageAmount) ? Math.max(0, Math.floor(messageAmount)) : 0;
  if (safeAmount <= 0) return false;

  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  const safeNowMs = Number.isFinite(nowMs) ? Math.floor(nowMs) : Date.now();
  const dateKey = buildActivityDateKey(safeNowMs);
  const documentId = `${guildKey}:${userKey}:${dateKey}`;

  try {
    await collection.updateOne(
      { _id: documentId },
      {
        $setOnInsert: {
          _id: documentId,
          guildId: guildKey,
          userId: userKey,
          dateKey,
          createdAtMs: safeNowMs,
          createdAt: new Date(safeNowMs)
        },
        $set: {
          updatedAtMs: safeNowMs,
          updatedAt: new Date(safeNowMs)
        },
        $inc: {
          messageCount: safeAmount
        }
      },
      { upsert: true }
    );
    return true;
  } catch (error) {
    console.warn("[StateStore] Failed to increment daily message activity:", error?.message || error);
    return false;
  }
}

async function incrementUserMessageXp(guildId, userId, xpAmount = 1, messageAmount = 1) {
  const collection = await getCollection("message_xp");
  if (!collection || !guildId || !userId) return null;

  const safeXpAmount = Number.isFinite(xpAmount) ? Math.max(0, Math.floor(xpAmount)) : 0;
  const safeMessageAmount = Number.isFinite(messageAmount) ? Math.max(0, Math.floor(messageAmount)) : 0;
  if (safeXpAmount <= 0 && safeMessageAmount <= 0) return null;

  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  const cacheKey = getMessageXpCacheKey(guildKey, userKey);

  return runMessageXpTask(cacheKey, async () => {
    try {
      const result = await collection.findOneAndUpdate(
        { _id: cacheKey },
        {
          $set: {
            guildId: guildKey,
            userId: userKey,
            updatedAt: new Date()
          },
          $inc: {
            xp: safeXpAmount,
            messageCount: safeMessageAmount
          }
        },
        {
          upsert: true,
          returnDocument: "after"
        }
      );

      const normalized = setCachedMessageXpDoc(result?.value || {}, guildKey, userKey);
      return normalized || null;
    } catch (error) {
      console.warn("[StateStore] Failed to increment message xp:", error?.message || error);
      return null;
    }
  });
}

async function getUserRecentMessageActivity(guildId, userId, options = {}) {
  const collection = await getCollection("message_activity_daily");
  if (!collection || !guildId || !userId) {
    return {
      messagesToday: 0,
      messagesThisWeek: 0
    };
  }

  const safeNowMs = Number.isFinite(options.nowMs) ? Math.floor(options.nowMs) : Date.now();
  const recentDateKeys = buildRecentActivityDateKeys(safeNowMs, 7);
  const todayKey = recentDateKeys[0];

  try {
    const docs = await collection
      .find({
        guildId: String(guildId || "").trim(),
        userId: String(userId || "").trim(),
        dateKey: { $in: recentDateKeys }
      })
      .toArray();

    let messagesToday = 0;
    let messagesThisWeek = 0;

    for (const doc of docs) {
      const messageCount = Math.max(0, Number.parseInt(doc?.messageCount, 10) || 0);
      messagesThisWeek += messageCount;
      if (String(doc?.dateKey || "") === todayKey) {
        messagesToday += messageCount;
      }
    }

    const pendingEntries = getPendingDailyMessageActivityEntries(guildId, userId, recentDateKeys);
    const pendingTotal = pendingEntries.reduce((total, entry) => total + entry.messageCount, 0);
    const pendingToday = pendingEntries
      .filter((entry) => entry.dateKey === todayKey)
      .reduce((total, entry) => total + entry.messageCount, 0);

    return {
      messagesToday: messagesToday + pendingToday,
      messagesThisWeek: messagesThisWeek + pendingTotal
    };
  } catch (error) {
    console.warn("[StateStore] Failed to read recent user message activity:", error?.message || error);
    return {
      messagesToday: 0,
      messagesThisWeek: 0
    };
  }
}

async function getUserMessageStats(guildId, userId) {
  const collection = await getCollection("message_xp");
  if (!collection || !guildId || !userId) {
    const progress = buildLevelProgress(0);
    return {
      xp: 0,
      messageCount: 0,
      level: 1,
      nextLevel: progress.nextLevel,
      xpIntoLevel: progress.xpIntoLevel,
      xpForNextLevel: progress.xpForNextLevel,
      streakCount: 0,
      nextXpEligibleAtMs: 0
    };
  }

  try {
    const cached = getCachedMessageXpDoc(guildId, userId);
    const doc = cached || (await collection.findOne({ _id: `${String(guildId)}:${String(userId)}` }));
    if (!doc) {
      const progress = buildLevelProgress(0);
      return {
        xp: 0,
        messageCount: 0,
        level: 1,
        nextLevel: progress.nextLevel,
        xpIntoLevel: progress.xpIntoLevel,
        xpForNextLevel: progress.xpForNextLevel,
        streakCount: 0,
        nextXpEligibleAtMs: 0
      };
    }

    const normalized = cached || setCachedMessageXpDoc(doc, guildId, userId);
    const progress = buildLevelProgress(normalized.xp);

    return {
      xp: normalized.xp,
      messageCount: normalized.messageCount,
      level: normalized.level,
      nextLevel: progress.nextLevel,
      xpIntoLevel: progress.xpIntoLevel,
      xpForNextLevel: progress.xpForNextLevel,
      streakCount: normalized.streakCount,
      nextXpEligibleAtMs: normalized.nextXpEligibleAtMs
    };
  } catch (error) {
    console.warn("[StateStore] Failed to read user message stats:", error?.message || error);
    const progress = buildLevelProgress(0);
    return {
      xp: 0,
      messageCount: 0,
      level: 1,
      nextLevel: progress.nextLevel,
      xpIntoLevel: progress.xpIntoLevel,
      xpForNextLevel: progress.xpForNextLevel,
      streakCount: 0,
      nextXpEligibleAtMs: 0
    };
  }
}

async function getRecentMessageActivityLeaderboard(guildId, options = {}) {
  const collection = await getCollection("message_activity_daily");
  if (!collection || !guildId) return [];

  const safeNowMs = Number.isFinite(options.nowMs) ? Math.floor(options.nowMs) : Date.now();
  const safeDayCount = Math.max(1, Number.parseInt(options.dayCount, 10) || 7);
  const safeLimit = Math.max(0, Number.parseInt(options.limit, 10) || 0);
  const dateKeys = buildRecentActivityDateKeys(safeNowMs, safeDayCount);

  try {
    const pipeline = [
      {
        $match: {
          guildId: String(guildId || "").trim(),
          dateKey: { $in: dateKeys }
        }
      },
      {
        $group: {
          _id: "$userId",
          messageCount: { $sum: { $ifNull: ["$messageCount", 0] } }
        }
      },
      {
        $project: {
          _id: 0,
          userId: "$_id",
          messageCount: 1
        }
      },
      {
        $sort: {
          messageCount: -1,
          userId: 1
        }
      }
    ];

    if (safeLimit > 0) {
      pipeline.push({ $limit: safeLimit });
    }

    const docs = await collection.aggregate(pipeline).toArray();
    const combined = new Map(
      docs.map((doc) => [
        String(doc?.userId || ""),
        Math.max(0, Number.parseInt(doc?.messageCount, 10) || 0)
      ])
    );

    const pendingEntries = getPendingDailyMessageActivityEntries(guildId, null, dateKeys);
    for (const entry of pendingEntries) {
      combined.set(entry.userId, (combined.get(entry.userId) || 0) + entry.messageCount);
    }

    const entries = Array.from(combined.entries())
      .map(([userId, messageCount]) => ({ userId, messageCount }))
      .sort((left, right) => {
        if (right.messageCount !== left.messageCount) return right.messageCount - left.messageCount;
        return left.userId.localeCompare(right.userId);
      });

    return safeLimit > 0 ? entries.slice(0, safeLimit) : entries;
  } catch (error) {
    console.warn("[StateStore] Failed to read recent activity leaderboard:", error?.message || error);
    return [];
  }
}

async function getGuildMessageCountTotals(guildId) {
  const collection = await getCollection("message_xp");
  if (!collection || !guildId) {
    return {
      totalMessageCount: 0,
      trackedUserCount: 0,
      totalXp: 0
    };
  }

  try {
    const [result] = await collection
      .aggregate([
        { $match: { guildId: String(guildId || "").trim() } },
        {
          $group: {
            _id: null,
            totalMessageCount: { $sum: { $ifNull: ["$messageCount", 0] } },
            trackedUserCount: { $sum: 1 },
            totalXp: { $sum: { $ifNull: ["$xp", 0] } }
          }
        }
      ])
      .toArray();

    return {
      totalMessageCount: Math.max(0, Number.parseInt(result?.totalMessageCount, 10) || 0),
      trackedUserCount: Math.max(0, Number.parseInt(result?.trackedUserCount, 10) || 0),
      totalXp: Math.max(0, Number.parseInt(result?.totalXp, 10) || 0)
    };
  } catch (error) {
    console.warn("[StateStore] Failed to read guild message totals:", error?.message || error);
    return {
      totalMessageCount: 0,
      trackedUserCount: 0,
      totalXp: 0
    };
  }
}

async function getMessageCountLeaderboard(guildId, limit = 0) {
  const collection = await getCollection("message_xp");
  if (!collection || !guildId) return [];

  const safeLimit = Number.parseInt(limit, 10) || 0;

  try {
    const cursor = collection
      .find({ guildId: String(guildId || "").trim() })
      .sort({ messageCount: -1, xp: -1, updatedAt: 1 });

    if (safeLimit > 0) {
      cursor.limit(Math.max(1, safeLimit));
    }

    const docs = await cursor.toArray();
    return docs.map((doc) => ({
      userId: String(doc.userId || ""),
      xp: Math.max(0, Number.parseInt(doc.xp, 10) || 0),
      messageCount: Math.max(0, Number.parseInt(doc.messageCount, 10) || 0),
      level: Math.max(1, Number.parseInt(doc.level, 10) || getLevelFromXp(doc.xp)),
      streakCount: Math.max(0, Number.parseInt(doc.streakCount, 10) || 0)
    }));
  } catch (error) {
    console.warn("[StateStore] Failed to read message-count leaderboard:", error?.message || error);
    return [];
  }
}

async function getMessageLeaderboard(guildId, limit = 10) {
  const collection = await getCollection("message_xp");
  if (!collection || !guildId) return [];

  const safeLimit = Math.min(25, Math.max(1, Number.parseInt(limit, 10) || 10));

  try {
    const docs = await collection
      .find({ guildId: String(guildId) })
      .sort({ xp: -1, messageCount: -1, updatedAt: 1 })
      .limit(safeLimit)
      .toArray();

    return docs.map((doc) => ({
      userId: String(doc.userId || ""),
      xp: Math.max(0, Number.parseInt(doc.xp, 10) || 0),
      messageCount: Math.max(0, Number.parseInt(doc.messageCount, 10) || 0),
      level: Math.max(1, Number.parseInt(doc.level, 10) || getLevelFromXp(doc.xp)),
      streakCount: Math.max(0, Number.parseInt(doc.streakCount, 10) || 0)
    }));
  } catch (error) {
    console.warn("[StateStore] Failed to read message leaderboard:", error?.message || error);
    return [];
  }
}

function buildDefaultInviteStats(guildId, userId) {
  return {
    guildId: String(guildId || "").trim(),
    userId: String(userId || "").trim(),
    totalInvites: 0,
    realInvites: 0,
    fakeInvites: 0,
    leftInvites: 0
  };
}

function normalizeInviteStatsDoc(doc, guildId, userId) {
  const fallback = buildDefaultInviteStats(guildId, userId);
  if (!doc || typeof doc !== "object") return fallback;

  const normalizedGuildId = String(doc.guildId || fallback.guildId).trim();
  const normalizedUserId = String(doc.userId || fallback.userId).trim();

  return {
    guildId: normalizedGuildId || fallback.guildId,
    userId: normalizedUserId || fallback.userId,
    totalInvites: Math.max(0, Number.parseInt(doc.totalInvites, 10) || 0),
    realInvites: Math.max(0, Number.parseInt(doc.realInvites, 10) || 0),
    fakeInvites: Math.max(0, Number.parseInt(doc.fakeInvites, 10) || 0),
    leftInvites: Math.max(0, Number.parseInt(doc.leftInvites, 10) || 0)
  };
}

async function getInviteStats(guildId, userId) {
  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  if (!guildKey || !userKey) return buildDefaultInviteStats(guildKey, userKey);

  const collection = await getCollection("invite_stats");
  if (!collection) return buildDefaultInviteStats(guildKey, userKey);

  try {
    const doc = await collection.findOne({ _id: `${guildKey}:${userKey}` });
    return normalizeInviteStatsDoc(doc, guildKey, userKey);
  } catch (error) {
    console.warn("[StateStore] Failed to read invite stats:", error?.message || error);
    return buildDefaultInviteStats(guildKey, userKey);
  }
}

async function upsertInviteStats(stats) {
  const collection = await getCollection("invite_stats");
  if (!collection) return null;

  const normalized = normalizeInviteStatsDoc(stats, stats?.guildId, stats?.userId);
  if (!normalized.guildId || !normalized.userId) return null;

  try {
    await collection.updateOne(
      { _id: `${normalized.guildId}:${normalized.userId}` },
      {
        $set: {
          guildId: normalized.guildId,
          userId: normalized.userId,
          totalInvites: normalized.totalInvites,
          realInvites: normalized.realInvites,
          fakeInvites: normalized.fakeInvites,
          leftInvites: normalized.leftInvites,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );

    return normalized;
  } catch (error) {
    console.warn("[StateStore] Failed to save invite stats:", error?.message || error);
    return null;
  }
}

async function adjustInviteStats(
  guildId,
  userId,
  { totalDelta = 0, realDelta = 0, fakeDelta = 0, leftDelta = 0 } = {}
) {
  const current = await getInviteStats(guildId, userId);
  const next = {
    guildId: current.guildId,
    userId: current.userId,
    totalInvites: Math.max(0, current.totalInvites + (Number.parseInt(totalDelta, 10) || 0)),
    realInvites: Math.max(0, current.realInvites + (Number.parseInt(realDelta, 10) || 0)),
    fakeInvites: Math.max(0, current.fakeInvites + (Number.parseInt(fakeDelta, 10) || 0)),
    leftInvites: Math.max(0, current.leftInvites + (Number.parseInt(leftDelta, 10) || 0))
  };

  return upsertInviteStats(next);
}

function buildDefaultInviteMemberJoin(guildId, memberId) {
  return {
    guildId: String(guildId || "").trim(),
    memberId: String(memberId || "").trim(),
    inviterId: null,
    inviteCode: null,
    joinKind: "unknown",
    currentlyInGuild: false,
    joinedAtMs: 0,
    lastLeaveAtMs: 0,
    rejoinCount: 0
  };
}

function normalizeInviteMemberJoinDoc(doc, guildId, memberId) {
  const fallback = buildDefaultInviteMemberJoin(guildId, memberId);
  if (!doc || typeof doc !== "object") return fallback;

  return {
    guildId: String(doc.guildId || fallback.guildId).trim() || fallback.guildId,
    memberId: String(doc.memberId || fallback.memberId).trim() || fallback.memberId,
    inviterId: String(doc.inviterId || "").trim() || null,
    inviteCode: String(doc.inviteCode || "").trim() || null,
    joinKind: ["real", "fake", "suspected_alt", "unknown"].includes(String(doc.joinKind || "").trim())
      ? String(doc.joinKind).trim()
      : "unknown",
    currentlyInGuild: doc.currentlyInGuild === true,
    joinedAtMs: Math.max(0, Number.parseInt(doc.joinedAtMs, 10) || 0),
    lastLeaveAtMs: Math.max(0, Number.parseInt(doc.lastLeaveAtMs, 10) || 0),
    rejoinCount: Math.max(0, Number.parseInt(doc.rejoinCount, 10) || 0)
  };
}

async function getInviteMemberJoin(guildId, memberId) {
  const guildKey = String(guildId || "").trim();
  const memberKey = String(memberId || "").trim();
  if (!guildKey || !memberKey) return buildDefaultInviteMemberJoin(guildKey, memberKey);

  const collection = await getCollection("invite_member_joins");
  if (!collection) return buildDefaultInviteMemberJoin(guildKey, memberKey);

  try {
    const doc = await collection.findOne({ _id: `${guildKey}:${memberKey}` });
    return normalizeInviteMemberJoinDoc(doc, guildKey, memberKey);
  } catch (error) {
    console.warn("[StateStore] Failed to read invite member join:", error?.message || error);
    return buildDefaultInviteMemberJoin(guildKey, memberKey);
  }
}

async function upsertInviteMemberJoin(record) {
  const collection = await getCollection("invite_member_joins");
  if (!collection) return null;

  const normalized = normalizeInviteMemberJoinDoc(record, record?.guildId, record?.memberId);
  if (!normalized.guildId || !normalized.memberId) return null;

  try {
    await collection.updateOne(
      { _id: `${normalized.guildId}:${normalized.memberId}` },
      {
        $set: {
          guildId: normalized.guildId,
          memberId: normalized.memberId,
          inviterId: normalized.inviterId,
          inviteCode: normalized.inviteCode,
          joinKind: normalized.joinKind,
          currentlyInGuild: normalized.currentlyInGuild,
          joinedAtMs: normalized.joinedAtMs,
          lastLeaveAtMs: normalized.lastLeaveAtMs,
          rejoinCount: normalized.rejoinCount,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );

    return normalized;
  } catch (error) {
    console.warn("[StateStore] Failed to save invite member join:", error?.message || error);
    return null;
  }
}

async function registerInviteJoin({
  guildId,
  memberId,
  inviterId = null,
  inviteCode = null,
  joinKind = "unknown",
  joinedAtMs = Date.now()
} = {}) {
  const guildKey = String(guildId || "").trim();
  const memberKey = String(memberId || "").trim();
  if (!guildKey || !memberKey) return null;

  const normalizedJoinKind = ["real", "fake", "suspected_alt", "unknown"].includes(joinKind)
    ? joinKind
    : "unknown";
  const inviterKey = String(inviterId || "").trim() || null;
  const safeInviteCode = String(inviteCode || "").trim() || null;
  const safeJoinedAtMs = Math.max(0, Number.parseInt(joinedAtMs, 10) || Date.now());

  const previous = await getInviteMemberJoin(guildKey, memberKey);
  if (previous.currentlyInGuild === true) {
    return {
      ok: true,
      changed: false,
      inviterStats: inviterKey ? await getInviteStats(guildKey, inviterKey) : null,
      attribution: previous,
      previous
    };
  }

  let inviterStats = null;
  if (inviterKey) {
    if (normalizedJoinKind === "real") {
      inviterStats = await adjustInviteStats(guildKey, inviterKey, { totalDelta: 1, realDelta: 1 });
    } else if (normalizedJoinKind === "fake" || normalizedJoinKind === "suspected_alt") {
      inviterStats = await adjustInviteStats(guildKey, inviterKey, { fakeDelta: 1 });
    } else {
      inviterStats = await getInviteStats(guildKey, inviterKey);
    }
  }

  const next = {
    guildId: guildKey,
    memberId: memberKey,
    inviterId: inviterKey,
    inviteCode: safeInviteCode,
    joinKind: normalizedJoinKind,
    currentlyInGuild: true,
    joinedAtMs: safeJoinedAtMs,
    lastLeaveAtMs: previous.lastLeaveAtMs,
    rejoinCount: previous.joinedAtMs > 0 ? previous.rejoinCount + 1 : previous.rejoinCount
  };

  const saved = await upsertInviteMemberJoin(next);

  return {
    ok: true,
    changed: true,
    inviterStats,
    attribution: saved || next,
    previous
  };
}

async function registerInviteLeave({ guildId, memberId, leftAtMs = Date.now() } = {}) {
  const guildKey = String(guildId || "").trim();
  const memberKey = String(memberId || "").trim();
  if (!guildKey || !memberKey) return null;

  const previous = await getInviteMemberJoin(guildKey, memberKey);
  if (!previous.currentlyInGuild) {
    return {
      ok: true,
      changed: false,
      inviterStats: previous.inviterId ? await getInviteStats(guildKey, previous.inviterId) : null,
      attribution: previous,
      previous
    };
  }

  let inviterStats = null;
  if (previous.inviterId && previous.joinKind === "real") {
    inviterStats = await adjustInviteStats(guildKey, previous.inviterId, { totalDelta: -1, leftDelta: 1 });
  } else if (previous.inviterId) {
    inviterStats = await getInviteStats(guildKey, previous.inviterId);
  }

  const next = {
    ...previous,
    currentlyInGuild: false,
    lastLeaveAtMs: Math.max(0, Number.parseInt(leftAtMs, 10) || Date.now())
  };

  const saved = await upsertInviteMemberJoin(next);

  return {
    ok: true,
    changed: true,
    inviterStats,
    attribution: saved || next,
    previous
  };
}

function buildDefaultEconomyProfile(guildId, userId) {
  return {
    guildId: String(guildId || "").trim(),
    userId: String(userId || "").trim(),
    balance: 0,
    petName: null,
    petFeedCount: 0,
    lastDailyAtMs: 0,
    lastWorkAtMs: 0,
    lastFedAtMs: 0,
    adoptedAtMs: 0,
    totalDailyClaimed: 0,
    totalWorkClaimed: 0,
    totalGiven: 0,
    totalReceived: 0
  };
}

function normalizeEconomyProfileDoc(doc, guildId, userId) {
  const fallback = buildDefaultEconomyProfile(guildId, userId);
  if (!doc || typeof doc !== "object") return fallback;

  const normalizedGuildId = String(doc.guildId || fallback.guildId).trim();
  const normalizedUserId = String(doc.userId || fallback.userId).trim();

  return {
    guildId: normalizedGuildId || fallback.guildId,
    userId: normalizedUserId || fallback.userId,
    balance: Math.max(0, Number.parseInt(doc.balance, 10) || 0),
    petName: typeof doc.petName === "string" && doc.petName.trim() ? doc.petName.trim() : null,
    petFeedCount: Math.max(0, Number.parseInt(doc.petFeedCount, 10) || 0),
    lastDailyAtMs: Math.max(0, Number.parseInt(doc.lastDailyAtMs, 10) || 0),
    lastWorkAtMs: Math.max(0, Number.parseInt(doc.lastWorkAtMs, 10) || 0),
    lastFedAtMs: Math.max(0, Number.parseInt(doc.lastFedAtMs, 10) || 0),
    adoptedAtMs: Math.max(0, Number.parseInt(doc.adoptedAtMs, 10) || 0),
    totalDailyClaimed: Math.max(0, Number.parseInt(doc.totalDailyClaimed, 10) || 0),
    totalWorkClaimed: Math.max(0, Number.parseInt(doc.totalWorkClaimed, 10) || 0),
    totalGiven: Math.max(0, Number.parseInt(doc.totalGiven, 10) || 0),
    totalReceived: Math.max(0, Number.parseInt(doc.totalReceived, 10) || 0)
  };
}

async function getEconomyProfile(guildId, userId) {
  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  if (!guildKey || !userKey) return buildDefaultEconomyProfile(guildKey, userKey);

  const collection = await getCollection("economy_profiles");
  if (!collection) return buildDefaultEconomyProfile(guildKey, userKey);

  try {
    const doc = await collection.findOne({ _id: `${guildKey}:${userKey}` });
    return normalizeEconomyProfileDoc(doc, guildKey, userKey);
  } catch (error) {
    console.warn("[StateStore] Failed to read economy profile:", error?.message || error);
    return buildDefaultEconomyProfile(guildKey, userKey);
  }
}

async function claimEconomyReward(
  guildId,
  userId,
  rewardAmount,
  cooldownMs,
  lastClaimField,
  totalClaimField
) {
  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  const safeRewardAmount = Number.parseInt(rewardAmount, 10);
  const safeCooldownMs = Number.parseInt(cooldownMs, 10);

  if (!guildKey || !userKey || !Number.isSafeInteger(safeRewardAmount) || safeRewardAmount <= 0) {
    return { ok: false, reason: "invalid" };
  }

  const collection = await getCollection("economy_profiles");
  if (!collection) return { ok: false, reason: "unavailable" };

  const nowMs = Date.now();
  const key = `${guildKey}:${userKey}`;

  try {
    const existingDoc = await collection.findOne({ _id: key });
    const existingProfile = normalizeEconomyProfileDoc(existingDoc, guildKey, userKey);
    const lastClaimAtMs = Math.max(0, Number.parseInt(existingProfile[lastClaimField], 10) || 0);

    if (
      Number.isSafeInteger(safeCooldownMs) &&
      safeCooldownMs > 0 &&
      lastClaimAtMs > 0 &&
      nowMs - lastClaimAtMs < safeCooldownMs
    ) {
      return {
        ok: false,
        reason: "cooldown",
        retryAtMs: lastClaimAtMs + safeCooldownMs,
        profile: existingProfile
      };
    }

    await collection.updateOne(
      { _id: key },
      {
        $set: {
          guildId: guildKey,
          userId: userKey,
          [lastClaimField]: nowMs,
          updatedAt: new Date()
        },
        $inc: {
          balance: safeRewardAmount,
          [totalClaimField]: safeRewardAmount
        }
      },
      { upsert: true }
    );

    const updatedDoc = await collection.findOne({ _id: key });
    const updatedProfile = normalizeEconomyProfileDoc(updatedDoc, guildKey, userKey);

    return {
      ok: true,
      amount: safeRewardAmount,
      profile: updatedProfile
    };
  } catch (error) {
    console.warn("[StateStore] Failed to claim economy reward:", error?.message || error);
    return { ok: false, reason: "error" };
  }
}

async function claimEconomyDaily(guildId, userId, rewardAmount, cooldownMs = 24 * 60 * 60 * 1000) {
  return claimEconomyReward(
    guildId,
    userId,
    rewardAmount,
    cooldownMs,
    "lastDailyAtMs",
    "totalDailyClaimed"
  );
}

async function claimEconomyWork(guildId, userId, rewardAmount, cooldownMs = 60 * 60 * 1000) {
  return claimEconomyReward(
    guildId,
    userId,
    rewardAmount,
    cooldownMs,
    "lastWorkAtMs",
    "totalWorkClaimed"
  );
}

async function transferEconomyBalance(guildId, senderUserId, targetUserId, amount) {
  const guildKey = String(guildId || "").trim();
  const senderKey = String(senderUserId || "").trim();
  const targetKey = String(targetUserId || "").trim();
  const safeAmount = Number.parseInt(amount, 10);

  if (!guildKey || !senderKey || !targetKey || !Number.isSafeInteger(safeAmount) || safeAmount <= 0) {
    return { ok: false, reason: "invalid" };
  }

  if (senderKey === targetKey) {
    return { ok: false, reason: "self" };
  }

  const collection = await getCollection("economy_profiles");
  if (!collection) return { ok: false, reason: "unavailable" };

  const senderDocKey = `${guildKey}:${senderKey}`;
  const targetDocKey = `${guildKey}:${targetKey}`;

  try {
    const debitResult = await collection.updateOne(
      { _id: senderDocKey, balance: { $gte: safeAmount } },
      {
        $set: {
          guildId: guildKey,
          userId: senderKey,
          updatedAt: new Date()
        },
        $inc: {
          balance: -safeAmount,
          totalGiven: safeAmount
        }
      }
    );

    if (!debitResult?.matchedCount || !debitResult?.modifiedCount) {
      return { ok: false, reason: "insufficient" };
    }

    try {
      await collection.updateOne(
        { _id: targetDocKey },
        {
          $set: {
            guildId: guildKey,
            userId: targetKey,
            updatedAt: new Date()
          },
          $inc: {
            balance: safeAmount,
            totalReceived: safeAmount
          }
        },
        { upsert: true }
      );
    } catch (creditError) {
      await collection
        .updateOne(
          { _id: senderDocKey },
          {
            $set: { updatedAt: new Date() },
            $inc: {
              balance: safeAmount,
              totalGiven: -safeAmount
            }
          }
        )
        .catch(() => null);

      throw creditError;
    }

    const [senderDoc, targetDoc] = await Promise.all([
      collection.findOne({ _id: senderDocKey }),
      collection.findOne({ _id: targetDocKey })
    ]);

    return {
      ok: true,
      amount: safeAmount,
      senderProfile: normalizeEconomyProfileDoc(senderDoc, guildKey, senderKey),
      targetProfile: normalizeEconomyProfileDoc(targetDoc, guildKey, targetKey)
    };
  } catch (error) {
    console.warn("[StateStore] Failed to transfer economy balance:", error?.message || error);
    return { ok: false, reason: "error" };
  }
}

async function adoptEconomyPet(guildId, userId, petName) {
  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  const petValue = String(petName || "").trim();
  if (!guildKey || !userKey || !petValue) return { ok: false, reason: "invalid" };

  const collection = await getCollection("economy_profiles");
  if (!collection) return { ok: false, reason: "unavailable" };

  const key = `${guildKey}:${userKey}`;
  const nowMs = Date.now();

  try {
    const previousDoc = await collection.findOne({ _id: key });
    const previousProfile = normalizeEconomyProfileDoc(previousDoc, guildKey, userKey);

    await collection.updateOne(
      { _id: key },
      {
        $set: {
          guildId: guildKey,
          userId: userKey,
          petName: petValue,
          adoptedAtMs: nowMs,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );

    const updatedDoc = await collection.findOne({ _id: key });
    const updatedProfile = normalizeEconomyProfileDoc(updatedDoc, guildKey, userKey);

    return {
      ok: true,
      previousPetName: previousProfile.petName,
      profile: updatedProfile
    };
  } catch (error) {
    console.warn("[StateStore] Failed to adopt economy pet:", error?.message || error);
    return { ok: false, reason: "error" };
  }
}

async function feedEconomyPet(guildId, userId) {
  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  if (!guildKey || !userKey) return { ok: false, reason: "invalid" };

  const collection = await getCollection("economy_profiles");
  if (!collection) return { ok: false, reason: "unavailable" };

  const key = `${guildKey}:${userKey}`;
  const nowMs = Date.now();

  try {
    const existingDoc = await collection.findOne({ _id: key });
    const existingProfile = normalizeEconomyProfileDoc(existingDoc, guildKey, userKey);
    if (!existingProfile.petName) {
      return { ok: false, reason: "no_pet", profile: existingProfile };
    }

    await collection.updateOne(
      { _id: key },
      {
        $set: {
          guildId: guildKey,
          userId: userKey,
          lastFedAtMs: nowMs,
          updatedAt: new Date()
        },
        $inc: {
          petFeedCount: 1
        }
      }
    );

    const updatedDoc = await collection.findOne({ _id: key });
    return {
      ok: true,
      profile: normalizeEconomyProfileDoc(updatedDoc, guildKey, userKey)
    };
  } catch (error) {
    console.warn("[StateStore] Failed to feed economy pet:", error?.message || error);
    return { ok: false, reason: "error" };
  }
}

async function upsertCountingState(channelId, state) {
  const collection = await getCollection("counting_states");
  if (!collection) return false;

  const nextNumber = Number.parseInt(state?.nextNumber, 10);
  if (!Number.isSafeInteger(nextNumber) || nextNumber < 1) return false;

  const lastUserId = typeof state?.lastUserId === "string" ? state.lastUserId : null;

  try {
    await collection.updateOne(
      { _id: String(channelId) },
      {
        $set: {
          nextNumber,
          lastUserId,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
    return true;
  } catch (error) {
    console.warn("[StateStore] Failed to save counting state:", error?.message || error);
    return false;
  }
}

async function loadActiveGiveaways() {
  const collection = await getCollection("active_giveaways");
  if (!collection) return [];

  try {
    const docs = await collection.find({}).toArray();
    return docs.map((doc) => ({
      messageId: String(doc?._id || doc?.messageId || ""),
      channelId: String(doc?.channelId || ""),
      winnerCount: Number.parseInt(doc?.winnerCount, 10) || 1,
      prize: String(doc?.prize || "").trim(),
      hostId: String(doc?.hostId || "").trim(),
      bonusRoleEntries: Array.isArray(doc?.bonusRoleEntries) ? doc.bonusRoleEntries : [],
      requiredRoleIds: Array.isArray(doc?.requiredRoleIds) ? doc.requiredRoleIds : [],
      endAtMs: Number(doc?.endAtMs) || Date.now(),
      entrants: objectToMap(doc?.entrants)
    }));
  } catch (error) {
    console.warn("[StateStore] Failed to load active giveaways:", error?.message || error);
    return [];
  }
}

async function upsertActiveGiveaway(config) {
  const collection = await getCollection("active_giveaways");
  if (!collection || !config?.messageId) return false;

  try {
    await collection.updateOne(
      { _id: String(config.messageId) },
      {
        $set: {
          messageId: String(config.messageId),
          channelId: String(config.channelId || ""),
          winnerCount: Number(config.winnerCount) || 1,
          prize: String(config.prize || ""),
          hostId: String(config.hostId || ""),
          bonusRoleEntries: Array.isArray(config.bonusRoleEntries) ? config.bonusRoleEntries : [],
          requiredRoleIds: Array.isArray(config.requiredRoleIds) ? config.requiredRoleIds : [],
          endAtMs: Number(config.endAtMs) || Date.now(),
          entrants: mapToObject(config.entrants),
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
    return true;
  } catch (error) {
    console.warn("[StateStore] Failed to save active giveaway:", error?.message || error);
    return false;
  }
}

async function deleteActiveGiveaway(messageId) {
  const collection = await getCollection("active_giveaways");
  if (!collection || !messageId) return false;

  try {
    await collection.deleteOne({ _id: String(messageId) });
    return true;
  } catch (error) {
    console.warn("[StateStore] Failed to delete active giveaway:", error?.message || error);
    return false;
  }
}

function normalizeCompletedGiveawayDoc(doc) {
  const giveawayMessageId = String(doc?._id || doc?.giveawayMessageId || "").trim();
  if (!giveawayMessageId) return null;

  const winnerHistoryArray = Array.isArray(doc?.winnerHistory) ? doc.winnerHistory : [];
  const lookupIds = Array.isArray(doc?.lookupIds) ? doc.lookupIds : [giveawayMessageId];

  return {
    giveawayMessageId,
    channelId: String(doc?.channelId || "").trim(),
    prize: String(doc?.prize || "").trim(),
    hostId: String(doc?.hostId || "").trim(),
    ticketPool: objectToMap(doc?.ticketPool),
    winnerHistory: new Set(winnerHistoryArray),
    lookupIds
  };
}

async function upsertCompletedGiveaway(config) {
  const collection = await getCollection("completed_giveaways");
  if (!collection || !config?.giveawayMessageId) return false;

  const giveawayMessageId = String(config.giveawayMessageId).trim();
  if (!giveawayMessageId) return false;

  const lookupIds = Array.from(
    new Set(
      [giveawayMessageId, ...(Array.isArray(config.lookupIds) ? config.lookupIds : [])]
        .map((id) => String(id || "").trim())
        .filter(Boolean)
    )
  );

  try {
    await collection.updateOne(
      { _id: giveawayMessageId },
      {
        $set: {
          giveawayMessageId,
          channelId: String(config.channelId || ""),
          prize: String(config.prize || ""),
          hostId: String(config.hostId || ""),
          ticketPool: mapToObject(config.ticketPool),
          winnerHistory: Array.from(config.winnerHistory || []),
          lookupIds,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
    return true;
  } catch (error) {
    console.warn("[StateStore] Failed to save completed giveaway:", error?.message || error);
    return false;
  }
}

async function findCompletedGiveaway(giveawayId) {
  const collection = await getCollection("completed_giveaways");
  if (!collection || !giveawayId) return null;

  try {
    const target = String(giveawayId).trim();
    const doc =
      (await collection.findOne({ _id: target })) ||
      (await collection.findOne({ lookupIds: target }));

    return normalizeCompletedGiveawayDoc(doc);
  } catch (error) {
    console.warn("[StateStore] Failed to load completed giveaway:", error?.message || error);
    return null;
  }
}

async function closeStateStore() {
  if (!mongoClient) return;
  try {
    await mongoClient.close();
  } catch {
    // ignore close errors
  } finally {
    mongoClient = null;
    mongoDb = null;
    connectPromise = null;
    schemaEnsured = false;
  }
}

async function hasBnsifyTrackedUser(guildId, userId) {
  const userKey = String(userId || "").trim();
  console.log(`[VanityDebug] hasBnsifyTrackedUser called for userKey=${userKey}`);
  if (!userKey) return null;

  const collection = await getCollection("bnsify_users");
  if (!collection) {
    console.log(`[VanityDebug] hasBnsifyTrackedUser: no collection`);
    return null;
  }

  try {
    const doc = await collection.findOne({ _id: userKey, isDetected: true });
    console.log(`[VanityDebug] hasBnsifyTrackedUser: doc found=${Boolean(doc?._id)}`);
    return Boolean(doc?._id);
  } catch (err) {
    console.error(`[VanityDebug] hasBnsifyTrackedUser error:`, err?.message);
    return null;
  }
}

async function addBnsifyTrackedUser(guildId, userId) {
  const guildKey = String(guildId || "").trim();
  const userKey = String(userId || "").trim();
  console.log(`[VanityDebug] addBnsifyTrackedUser called for userKey=${userKey}`);
  if (!userKey) return { ok: false, inserted: false };

  const collection = await getCollection("bnsify_users");
  if (!collection) {
    console.log(`[VanityDebug] addBnsifyTrackedUser: no collection`);
    return { ok: false, inserted: false };
  }

  try {
    const now = new Date();
    const result = await collection.updateOne(
      { _id: userKey },
      {
        $set: {
          guildId: guildKey || null,
          userId: userKey,
          isDetected: true,
          firstDetectedAt: now,
          lastDetectedAt: now,
          updatedAtMs: Date.now(),
          updatedAt: now
        },
        $inc: {
          totalDetections: 1
        }
      },
      { upsert: true }
    );

    const isNewUpsert = Number(result?.upsertedCount || 0) > 0;
    console.log(`[VanityDebug] addBnsifyTrackedUser: isNewUpsert=${isNewUpsert}, modified=${result?.modifiedCount}, upserted=${result?.upsertedCount}`);
    return {
      ok: true,
      inserted: isNewUpsert
    };
  } catch (err) {
    console.error(`[VanityDebug] addBnsifyTrackedUser error:`, err?.message);
    return { ok: false, inserted: false };
  }
}

async function removeBnsifyTrackedUser(guildId, userId) {
  const userKey = String(userId || "").trim();
  if (!userKey) return false;

  const collection = await getCollection("bnsify_users");
  if (!collection) return false;

  try {
    const result = await collection.updateOne(
      { _id: userKey, isDetected: true },
      {
        $set: {
          isDetected: false,
          updatedAtMs: Date.now(),
          updatedAt: new Date()
        }
      }
    );
    return Number(result?.modifiedCount || 0) > 0;
  } catch {
    return false;
  }
}

function normalizeVouchCounterKey(counterKey) {
  return String(counterKey || "").trim() || null;
}

function normalizeVouchRecordId(recordId, messageId = null) {
  const normalizedRecordId = String(recordId || "").trim();
  if (normalizedRecordId) return normalizedRecordId;

  const normalizedMessageId = String(messageId || "").trim();
  return normalizedMessageId || null;
}

async function getVouchCounterDocument(guildId, counterKey) {
  const guildKey = String(guildId || "").trim();
  const normalizedCounterKey = normalizeVouchCounterKey(counterKey);
  if (!guildKey || !normalizedCounterKey) return null;

  const collection = await getCollection("vouch_counters");
  if (!collection) return null;

  try {
    return await collection.findOne({ _id: normalizedCounterKey, guildId: guildKey });
  } catch {
    return null;
  }
}

async function loadVouchCounterDocumentsByGuild(guildId) {
  const guildKey = String(guildId || "").trim();
  if (!guildKey) return [];

  const collection = await getCollection("vouch_counters");
  if (!collection) return [];

  try {
    return await collection.find({ guildId: guildKey }).toArray();
  } catch {
    return [];
  }
}

async function setVouchCounterTotal(guildId, counterKey, totalVouches, metadata = {}) {
  const guildKey = String(guildId || "").trim();
  const normalizedCounterKey = normalizeVouchCounterKey(counterKey);
  const normalizedTotal = Number.parseInt(totalVouches, 10);
  if (!guildKey || !normalizedCounterKey) return { ok: false, totalVouches: null };
  if (!Number.isSafeInteger(normalizedTotal)) return { ok: false, totalVouches: null };

  const collection = await getCollection("vouch_counters");
  if (!collection) return { ok: false, totalVouches: null };

  const nowMs = Date.now();
  const now = new Date(nowMs);

  try {
    const result = await collection.findOneAndUpdate(
      { _id: normalizedCounterKey },
      {
        $set: {
          guildId: guildKey,
          channelId: String(metadata?.channelId || normalizedCounterKey).trim(),
          creatorKey: String(metadata?.creatorKey || "").trim() || null,
          creatorName: String(metadata?.creatorName || "").trim() || null,
          totalVouches: normalizedTotal,
          updatedAtMs: nowMs,
          updatedAt: now
        },
        $setOnInsert: {
          createdAtMs: nowMs,
          createdAt: now
        }
      },
      {
        upsert: true,
        returnDocument: "after"
      }
    );

    const resultDoc = result?.value && typeof result.value === "object" ? result.value : result;
    const nextTotal = Number.parseInt(resultDoc?.totalVouches, 10);
    return {
      ok: Number.isSafeInteger(nextTotal),
      totalVouches: Number.isSafeInteger(nextTotal) ? nextTotal : null
    };
  } catch (error) {
    console.warn("[StateStore] Failed to set vouch counter:", error?.message || error);
    return { ok: false, totalVouches: null };
  }
}

async function incrementVouchCounterTotal(guildId, counterKey, amount = 1, metadata = {}) {
  const guildKey = String(guildId || "").trim();
  const normalizedCounterKey = normalizeVouchCounterKey(counterKey);
  const normalizedAmount = Number.parseInt(amount, 10);
  if (!guildKey || !normalizedCounterKey) return { ok: false, totalVouches: null };
  if (!Number.isSafeInteger(normalizedAmount)) return { ok: false, totalVouches: null };

  const collection = await getCollection("vouch_counters");
  if (!collection) return { ok: false, totalVouches: null };

  const nowMs = Date.now();
  const now = new Date(nowMs);

  try {
    const result = await collection.findOneAndUpdate(
      { _id: normalizedCounterKey },
      {
        $inc: {
          totalVouches: normalizedAmount
        },
        $set: {
          guildId: guildKey,
          channelId: String(metadata?.channelId || normalizedCounterKey).trim(),
          creatorKey: String(metadata?.creatorKey || "").trim() || null,
          creatorName: String(metadata?.creatorName || "").trim() || null,
          updatedAtMs: nowMs,
          updatedAt: now
        },
        $setOnInsert: {
          createdAtMs: nowMs,
          createdAt: now
        }
      },
      {
        upsert: true,
        returnDocument: "after"
      }
    );

    const resultDoc = result?.value && typeof result.value === "object" ? result.value : result;
    const nextTotal = Number.parseInt(resultDoc?.totalVouches, 10);
    return {
      ok: Number.isSafeInteger(nextTotal),
      totalVouches: Number.isSafeInteger(nextTotal) ? nextTotal : null
    };
  } catch (error) {
    console.warn("[StateStore] Failed to increment vouch counter:", error?.message || error);
    return { ok: false, totalVouches: null };
  }
}

async function upsertVouchRecord(payload) {
  const guildKey = String(payload?.guildId || "").trim();
  const recordId = normalizeVouchRecordId(payload?.recordId, payload?.messageId);
  if (!guildKey || !recordId) return false;

  const collection = await getCollection("vouches");
  if (!collection) return false;

  const nowMs = Date.now();
  const now = new Date(nowMs);
  const createdAtMsInput = Number.parseInt(payload?.createdAtMs, 10);
  const createdAtMs = Number.isSafeInteger(createdAtMsInput) && createdAtMsInput > 0 ? createdAtMsInput : nowMs;

  try {
    await collection.updateOne(
      { _id: recordId },
      {
        $set: {
          guildId: guildKey,
          channelId: String(payload?.channelId || "").trim() || null,
          messageId: String(payload?.messageId || "").trim() || null,
          creatorKey: String(payload?.creatorKey || "").trim() || null,
          creatorName: String(payload?.creatorName || "").trim() || null,
          creatorUserId: String(payload?.creatorUserId || "").trim() || null,
          userId: String(payload?.userId || "").trim() || null,
          buyerText: String(payload?.buyerText || "").trim() || null,
          orderType: String(payload?.orderType || "").trim() || null,
          feedback: String(payload?.feedback || "").trim() || null,
          comments: String(payload?.comments || payload?.feedback || "").trim() || null,
          rate: String(payload?.rate || "").trim() || null,
          vouchNumber: Number.isSafeInteger(Number.parseInt(payload?.vouchNumber, 10))
            ? Number.parseInt(payload?.vouchNumber, 10)
            : null,
          ticketId: String(payload?.ticketId || "").trim() || null,
          usedRecoveryOrder: payload?.usedRecoveryOrder === true,
          restoredFromMessageId: String(payload?.restoredFromMessageId || "").trim() || null,
          proofUrl: String(payload?.proofUrl || "").trim() || null,
          updatedAtMs: nowMs,
          updatedAt: now
        },
        $setOnInsert: {
          createdAtMs,
          createdAt: new Date(createdAtMs)
        }
      },
      { upsert: true }
    );
    return true;
  } catch (error) {
    console.warn("[StateStore] Failed to save vouch record:", error?.message || error);
    return false;
  }
}

async function findVouchRecordByMessageId(guildId, messageId) {
  const guildKey = String(guildId || "").trim();
  const messageKey = String(messageId || "").trim();
  if (!guildKey || !messageKey) return null;

  const collection = await getCollection("vouches");
  if (!collection) return null;

  try {
    return await collection.findOne({ guildId: guildKey, messageId: messageKey });
  } catch {
    return null;
  }
}

async function loadVouchRecordsByGuild(guildId, filters = {}) {
  const guildKey = String(guildId || "").trim();
  if (!guildKey) return [];

  const collection = await getCollection("vouches");
  if (!collection) return [];

  const query = { guildId: guildKey };
  const creatorKey = String(filters?.creatorKey || "").trim();
  const ticketId = String(filters?.ticketId || "").trim();
  const userId = String(filters?.userId || "").trim();
  if (creatorKey) query.creatorKey = creatorKey;
  if (ticketId) query.ticketId = ticketId;
  if (userId) query.userId = userId;
  if (filters?.usedRecoveryOrder === true) query.usedRecoveryOrder = true;

  try {
    return await collection
      .find(query)
      .sort({ createdAtMs: 1, updatedAtMs: 1, _id: 1 })
      .toArray();
  } catch {
    return [];
  }
}

function normalizeTicketCounterScope(scope) {
  const normalizedScope = String(scope || "").trim().toLowerCase();
  return normalizedScope || null;
}

function buildTicketCounterDocumentIdentity(guildId, scope = null) {
  const guildKey = String(guildId || "").trim();
  const scopeKey = normalizeTicketCounterScope(scope);
  const documentId = scopeKey ? `${guildKey}:${scopeKey}` : guildKey;

  return {
    guildKey,
    scopeKey,
    documentId
  };
}

async function getAndIncrementTicketCounter(guildId, scope = null) {
  const identity = buildTicketCounterDocumentIdentity(guildId, scope);
  if (!identity.guildKey) return { ok: false, count: null };

  const collection = await getCollection("ticket_counters");
  if (!collection) return { ok: false, count: null };

  try {
    const now = new Date();
    const result = await collection.findOneAndUpdate(
      { _id: identity.documentId },
      {
        $inc: { count: 1 },
        $set: {
          guildId: identity.guildKey,
          scope: identity.scopeKey,
          updatedAtMs: Date.now(),
          updatedAt: now
        },
        $setOnInsert: {
          createdAt: now
        }
      },
      {
        upsert: true,
        returnDocument: "after"
      }
    );

    const resultDoc = result?.value && typeof result.value === "object" ? result.value : result;
    const count = Number.parseInt(resultDoc?.count, 10);
    if (Number.isSafeInteger(count) && count > 0) {
      return { ok: true, count };
    }

    return { ok: false, count: null };
  } catch (err) {
    console.error("[StateStore] Failed to increment ticket counter:", err?.message);
    return { ok: false, count: null };
  }
}

async function setTicketCounterAtLeast(guildId, minimumCount, scope = null) {
  const identity = buildTicketCounterDocumentIdentity(guildId, scope);
  const normalizedMinimum = Number.parseInt(minimumCount, 10);
  if (!identity.guildKey) return false;
  if (!Number.isSafeInteger(normalizedMinimum) || normalizedMinimum < 0) return false;

  const collection = await getCollection("ticket_counters");
  if (!collection) return false;

  try {
    const existingDoc = await collection
      .findOne({ _id: identity.documentId }, { projection: { manualOverride: 1 } })
      .catch(() => null);

    if (existingDoc?.manualOverride === true) {
      return true;
    }

    const now = new Date();
    await collection.updateOne(
      { _id: identity.documentId },
      {
        $max: { count: normalizedMinimum },
        $set: {
          guildId: identity.guildKey,
          scope: identity.scopeKey,
          updatedAtMs: Date.now(),
          updatedAt: now
        },
        $setOnInsert: {
          createdAt: now
        }
      },
      { upsert: true }
    );
    return true;
  } catch (err) {
    console.error("[StateStore] Failed to raise ticket counter:", err?.message);
    return false;
  }
}

async function setTicketCounterTotal(guildId, totalCount, scope = null) {
  const identity = buildTicketCounterDocumentIdentity(guildId, scope);
  const normalizedTotal = Number.parseInt(totalCount, 10);
  if (!identity.guildKey) return { ok: false, count: null };
  if (!Number.isSafeInteger(normalizedTotal) || normalizedTotal < 0) {
    return { ok: false, count: null };
  }

  const collection = await getCollection("ticket_counters");
  if (!collection) return { ok: false, count: null };

  try {
    const now = new Date();
    await collection.updateOne(
      { _id: identity.documentId },
      {
        $set: {
          count: normalizedTotal,
          manualOverride: true,
          guildId: identity.guildKey,
          scope: identity.scopeKey,
          updatedAtMs: Date.now(),
          updatedAt: now
        },
        $setOnInsert: {
          createdAt: now
        }
      },
      { upsert: true }
    );

    return {
      ok: true,
      count: normalizedTotal
    };
  } catch (err) {
    console.error("[StateStore] Failed to set ticket counter:", err?.message);
    return { ok: false, count: null };
  }
}

async function loadTrackedChannelCounterOverrides() {
  const collection = await getCollection("tracked_channel_counter_overrides");
  if (!collection) return new Map();

  try {
    const docs = await collection.find({}, { projection: { _id: 1, count: 1 } }).toArray();
    const overrides = new Map();

    for (const doc of docs) {
      const channelId = String(doc?._id || "").trim();
      const count = Number.parseInt(doc?.count, 10);
      if (!channelId) continue;
      if (!Number.isSafeInteger(count) || count < 0) continue;
      overrides.set(channelId, count);
    }

    return overrides;
  } catch (err) {
    console.error("[StateStore] Failed to load tracked channel counter overrides:", err?.message);
    return new Map();
  }
}

async function upsertTrackedChannelCounterOverride(channelId, count) {
  const channelKey = String(channelId || "").trim();
  const normalizedCount = Number.parseInt(count, 10);
  if (!channelKey) return false;
  if (!Number.isSafeInteger(normalizedCount) || normalizedCount < 0) return false;

  const collection = await getCollection("tracked_channel_counter_overrides");
  if (!collection) return false;

  try {
    const now = new Date();
    await collection.updateOne(
      { _id: channelKey },
      {
        $set: {
          channelId: channelKey,
          count: normalizedCount,
          updatedAtMs: Date.now(),
          updatedAt: now
        },
        $setOnInsert: {
          createdAt: now
        }
      },
      { upsert: true }
    );
    return true;
  } catch (err) {
    console.error("[StateStore] Failed to save tracked channel counter override:", err?.message);
    return false;
  }
}

async function loadTicketTosAcceptedChannelIds(channelIds) {
  if (!Array.isArray(channelIds) || channelIds.length === 0) return new Set();

  const normalizedIds = [
    ...new Set(channelIds.map((channelId) => String(channelId || "").trim()).filter(Boolean))
  ];
  if (normalizedIds.length === 0) return new Set();

  const collection = await getCollection("ticket_tos_acceptances");
  if (!collection) return new Set();

  try {
    const docs = await collection
      .find({ _id: { $in: normalizedIds }, isAccepted: true }, { projection: { _id: 1 } })
      .toArray();
    return new Set(docs.map((doc) => String(doc?._id || "").trim()).filter(Boolean));
  } catch {
    return new Set();
  }
}

async function hasTicketTosAccepted(channelId) {
  const channelKey = String(channelId || "").trim();
  if (!channelKey) return null;

  const collection = await getCollection("ticket_tos_acceptances");
  if (!collection) return null;

  try {
    const doc = await collection.findOne({ _id: channelKey, isAccepted: true });
    return Boolean(doc?._id);
  } catch {
    return null;
  }
}

async function upsertTicketTosAcceptance(payload) {
  const guildKey = String(payload?.guildId || "").trim();
  const channelKey = String(payload?.channelId || "").trim();
  const ownerKey = String(payload?.ownerId || "").trim() || null;
  const acceptedByKey = String(payload?.acceptedByUserId || "").trim() || ownerKey;

  if (!guildKey || !channelKey) return false;

  const collection = await getCollection("ticket_tos_acceptances");
  if (!collection) return false;

  try {
    const now = new Date();
    await collection.updateOne(
      { _id: channelKey },
      {
        $set: {
          guildId: guildKey,
          channelId: channelKey,
          ownerId: ownerKey,
          acceptedByUserId: acceptedByKey,
          isAccepted: true,
          acceptedAtMs: Date.now(),
          acceptedAt: now,
          updatedAtMs: Date.now(),
          updatedAt: now
        },
        $setOnInsert: {
          createdAt: now
        }
      },
      { upsert: true }
    );
    return true;
  } catch {
    return false;
  }
}

async function deleteTicketTosAcceptance(channelId) {
  const channelKey = String(channelId || "").trim();
  if (!channelKey) return false;

  const collection = await getCollection("ticket_tos_acceptances");
  if (!collection) return false;

  try {
    await collection.deleteOne({ _id: channelKey });
    return true;
  } catch {
    return false;
  }
}

async function upsertTicketQueueEntry(payload) {
  const guildKey = String(payload?.guildId || "").trim();
  const channelKey = String(payload?.channelId || "").trim();
  const ownerKey = String(payload?.ownerId || "").trim() || null;
  const hasOrderItems = Object.prototype.hasOwnProperty.call(payload || {}, "orderItems");
  const orderItemsValue = String(payload?.orderItems || "").trim() || null;
  const hasPaymentMethod = Object.prototype.hasOwnProperty.call(payload || {}, "paymentMethod");
  const paymentMethodValue = String(payload?.paymentMethod || "").trim() || null;
  const hasTotal = Object.prototype.hasOwnProperty.call(payload || {}, "total");
  const totalValue = String(payload?.total || "").trim() || null;
  const selectedFormKey = String(payload?.selectedForm || "").trim().toLowerCase() || null;
  const explicitOrderStatus = String(payload?.orderStatus || "").trim().toLowerCase();
  const managerUserId = String(payload?.managerUserId || "").trim() || null;
  const managerTag = String(payload?.managerTag || "").trim() || null;
  const isStartedQueueEntry = payload?.isStartedQueueEntry === true;
  const queuedAtMsInput = Number.parseInt(payload?.queuedAtMs, 10);
  const hasExplicitQueuedAtMs = Number.isSafeInteger(queuedAtMsInput) && queuedAtMsInput > 0;

  const normalizeQueueStatus = (value) => {
    const raw = String(value || "").trim().toLowerCase();
    if (raw === "completed" || raw === "done" || raw === "finished") return "completed";
    if (raw === "in_progress" || raw === "in-progress" || raw === "in progress" || raw === "started") {
      return "in_progress";
    }
    return "waiting";
  };

  if (!guildKey || !channelKey) {
    return {
      ok: false,
      inserted: false,
      errorCode: null,
      errorName: null,
      errorMessage: "Missing guildId or channelId"
    };
  }

  const collection = await getCollection("ticket_queue_entries");
  if (!collection) {
    return {
      ok: false,
      inserted: false,
      errorCode: null,
      errorName: null,
      errorMessage: "MongoDB collection ticket_queue_entries unavailable"
    };
  }

  try {
    const nowMs = Date.now();
    const queuedAtMs = hasExplicitQueuedAtMs ? queuedAtMsInput : nowMs;
    const now = new Date(nowMs);
    const normalizedOrderStatus = normalizeQueueStatus(explicitOrderStatus);
    const setPayload = {
      guildId: guildKey,
      channelId: channelKey,
      ownerId: ownerKey,
      selectedForm: selectedFormKey,
      orderStatus: normalizedOrderStatus,
      updatedAtMs: nowMs,
      updatedAt: now
    };

    if (managerUserId) {
      setPayload.managerUserId = managerUserId;
    }

    if (managerTag) {
      setPayload.managerTag = managerTag;
    }

    if (hasOrderItems) {
      setPayload.orderItems = orderItemsValue;
    }

    if (hasPaymentMethod) {
      setPayload.paymentMethod = paymentMethodValue;
    }

    if (hasTotal) {
      setPayload.total = totalValue;
    }

    if (isStartedQueueEntry) {
      setPayload.isStartedQueueEntry = true;
    }

    if (hasExplicitQueuedAtMs) {
      setPayload.queuedAtMs = queuedAtMs;
      setPayload.queuedAt = new Date(queuedAtMs);
    }

    const setOnInsertPayload = {
      createdAt: now
    };

    if (!hasExplicitQueuedAtMs) {
      setOnInsertPayload.queuedAtMs = queuedAtMs;
      setOnInsertPayload.queuedAt = new Date(queuedAtMs);
    }

    const result = await collection.updateOne(
      { _id: channelKey },
      {
        $set: setPayload,
        $setOnInsert: setOnInsertPayload
      },
      { upsert: true }
    );

    return {
      ok: true,
      inserted: Number(result?.upsertedCount || 0) > 0,
      errorCode: null,
      errorName: null,
      errorMessage: null
    };
  } catch (error) {
    const errorCode =
      typeof error?.code === "number" || typeof error?.code === "string"
        ? String(error.code)
        : null;
    const errorName = String(error?.name || "").trim() || null;
    const errorMessage = String(error?.message || "").trim() || "Unknown MongoDB write error";

    const keyPattern =
      error?.keyPattern && typeof error.keyPattern === "object" ? JSON.stringify(error.keyPattern) : null;
    const keyValue =
      error?.keyValue && typeof error.keyValue === "object" ? JSON.stringify(error.keyValue) : null;
    const keyDetails = [keyPattern ? `pattern=${keyPattern}` : null, keyValue ? `value=${keyValue}` : null]
      .filter(Boolean)
      .join(" ");

    console.warn(
      `[StateStore] Failed to upsert ticket queue entry (guild: ${guildKey}, channel: ${channelKey}, owner: ${ownerKey || "none"})` +
        `${keyDetails ? ` ${keyDetails}` : ""}: ${errorMessage}`
    );

    return {
      ok: false,
      inserted: false,
      errorCode,
      errorName,
      errorMessage
    };
  }
}

async function getTicketQueuePosition(guildId, channelId) {
  const guildKey = String(guildId || "").trim();
  const channelKey = String(channelId || "").trim();
  if (!guildKey || !channelKey) {
    return { ok: false, queueNumber: null, ordersAhead: null, totalInQueue: 0, orderItems: null };
  }

  const collection = await getCollection("ticket_queue_entries");
  if (!collection) return { ok: false, queueNumber: null, ordersAhead: null, totalInQueue: 0, orderItems: null };

  const normalizeQueueStatus = (value) => {
    const raw = String(value || "").trim().toLowerCase();
    if (raw === "completed" || raw === "done" || raw === "finished") return "completed";
    if (raw === "in_progress" || raw === "in-progress" || raw === "in progress" || raw === "started") {
      return "in_progress";
    }
    return "waiting";
  };

  try {
    const docs = await collection
      .find({ guildId: guildKey, isStartedQueueEntry: true }, { projection: { _id: 1, orderStatus: 1, orderItems: 1 } })
      .sort({ queuedAtMs: 1, createdAt: 1, _id: 1 })
      .toArray();

    const activeDocs = docs.filter((doc) => normalizeQueueStatus(doc?.orderStatus) !== "completed");

    const totalInQueue = activeDocs.length;
    const queueIndex = activeDocs.findIndex((doc) => String(doc?._id || "") === channelKey);
    if (queueIndex === -1) {
      return { ok: true, queueNumber: null, ordersAhead: null, totalInQueue, orderItems: null };
    }

    const channelDoc = activeDocs[queueIndex] || null;

    return {
      ok: true,
      queueNumber: queueIndex + 1,
      ordersAhead: queueIndex,
      totalInQueue,
      orderItems: String(channelDoc?.orderItems || "").trim() || null
    };
  } catch {
    return { ok: false, queueNumber: null, ordersAhead: null, totalInQueue: 0, orderItems: null };
  }
}

async function pruneTicketQueueEntriesByGuild(guildId, activeChannelIds) {
  const guildKey = String(guildId || "").trim();
  if (!guildKey) return false;

  const collection = await getCollection("ticket_queue_entries");
  if (!collection) return false;

  const keepChannelIds = [
    ...new Set((Array.isArray(activeChannelIds) ? activeChannelIds : []).map((id) => String(id || "").trim()).filter(Boolean))
  ];

  try {
    if (!keepChannelIds.length) {
      await collection.deleteMany({ guildId: guildKey });
      return true;
    }

    await collection.deleteMany({ guildId: guildKey, _id: { $nin: keepChannelIds } });
    return true;
  } catch {
    return false;
  }
}

async function deleteTicketQueueEntry(channelId) {
  const channelKey = String(channelId || "").trim();
  if (!channelKey) return false;

  const collection = await getCollection("ticket_queue_entries");
  if (!collection) return false;

  try {
    await collection.deleteOne({ _id: channelKey });
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  initializeStateStore: connectStateStore,
  closeStateStore,
  loadCountingStateMap,
  upsertCountingState,
  loadActiveGiveaways,
  upsertActiveGiveaway,
  deleteActiveGiveaway,
  upsertCompletedGiveaway,
  findCompletedGiveaway,
  awardUserMessageXp,
  incrementUserMessageXp,
  getUserMessageStats,
  getUserRecentMessageActivity,
  getRecentMessageActivityLeaderboard,
  getGuildMessageCountTotals,
  getMessageCountLeaderboard,
  getMessageLeaderboard,
  getInviteStats,
  getInviteMemberJoin,
  registerInviteJoin,
  registerInviteLeave,
  hasBnsifyTrackedUser,
  addBnsifyTrackedUser,
  removeBnsifyTrackedUser,
  hasStartupNoticeBeenSent,
  markStartupNoticeSent,
  getEconomyProfile,
  claimEconomyDaily,
  claimEconomyWork,
  transferEconomyBalance,
  adoptEconomyPet,
  feedEconomyPet,
  loadAutoResponsesByGuild,
  upsertAutoResponse,
  deleteAutoResponse,
  deleteAutoResponsesByGuild,
  getAutomodEscalationState,
  upsertAutomodEscalationState,
  loadThreadTicketConfigsByGuild,
  upsertThreadTicketConfig,
  loadStickyMessagesByGuild,
  upsertStickyMessage,
  deleteStickyMessage,
  getGuildStockConfig,
  upsertGuildStockConfig,
  getTicketStatusPanelState,
  upsertTicketStatusPanelState,
  loadTicketAccessRoleConfigsByGuild,
  upsertTicketAccessRoleConfig,
  getAndIncrementTicketCounter,
  setTicketCounterAtLeast,
  setTicketCounterTotal,
  getVouchCounterDocument,
  loadVouchCounterDocumentsByGuild,
  setVouchCounterTotal,
  incrementVouchCounterTotal,
  upsertVouchRecord,
  findVouchRecordByMessageId,
  loadVouchRecordsByGuild,
  loadTrackedChannelCounterOverrides,
  upsertTrackedChannelCounterOverride,
  loadTicketTosAcceptedChannelIds,
  hasTicketTosAccepted,
  upsertTicketTosAcceptance,
  deleteTicketTosAcceptance,
  upsertTicketQueueEntry,
  getTicketQueuePosition,
  setTicketQueueOrderStatus,
  loadTicketQueueEntriesByGuild,
  loadTicketQueueEntry,
  getTicketQueueSnapshotByOwner,
  pruneTicketQueueEntriesByGuild,
  deleteTicketQueueEntry
};
