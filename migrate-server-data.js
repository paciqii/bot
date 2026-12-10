require("dotenv").config();

const { MongoClient, ServerApiVersion } = require("mongodb");

const SNOWFLAKE_PATTERN = /^\d{17,20}$/;
const SOURCE_GUILD_ID = String(process.env.MIGRATION_SOURCE_GUILD_ID || "").trim();
const TARGET_GUILD_ID = String(process.env.GUILD_ID || "").trim();
const APPLY_CHANGES = process.argv.includes("--apply");
const BACKUP_COLLECTION = "server_transfer_backups";

const LEGACY_TARGETS = Object.freeze({
  "1540727644327514222": "COMMS_TICKET_CATEGORY_ID",
  "1499410144981680348": "HELP_TICKET_CATEGORY_ID",
  "1509675824855519444": "ADMIN_ROLE_ID",
  "1534396094035922954": "SELLER_ROLE_ID",
  "1476445098173792341": "AUTOMOD_RESTRICTED_ROLE_ID",
  "1476667782509629440": "BUYER_ROLE_ID",
  "1476468500682768476": "TICKET_ALERT_ROLE_ID",
  "1482745058645115082": "AUTOMOD_LINK_MEDIA_CHANNEL_ID",
  "1490533712692248738": "TICKET_TRANSCRIPT_CHANNEL_ID",
  "1476445098173792343": "SERVER_TAG_ROLE_ID",
  "1487240083164627085": "SERVER_TAG_ANNOUNCE_CHANNEL_ID",
  "1491175145711206400": "BNSIFY_PROMO_ROLE_ID",
  "1494159590042894408": "BNSIFY_PROMO_ANNOUNCE_CHANNEL_ID",
  "1493328336343011408": "MEMBER_DIARY_RULES_CHANNEL_ID",
  "1493329647042035936": "MEMBER_DIARY_ROLE_ID",
  "1498091380126257232": "COUNTING_CHANNEL_ID",
  "1550683005759135816": "MEMBER_COUNT_VOICE_CHANNEL_ID",
  "1501605537710866552": "ITEM_VOUCH_COUNT_CHANNEL_ID",
  "1501605713905193233": "UGC_VOUCH_COUNT_CHANNEL_ID",
  "1495775251768934601": "REVIEW_COUNT_CHANNEL_ID",
  "1490376506764034210": "PROOF_LOG_COUNT_CHANNEL_ID",
  "1540728830392668311": "ORDER_COMMAND_CHANNEL_ID",
  "1548335229159346336": "ORDER_QUEUE_CHANNEL_ID",
  "1490741526777692282": "LEGACY_ORDER_PANEL_CHANNEL_ID",
  "1528608285354234027": "TICKET_STATUS_CHANNEL_ID",
  "1482748182005026836": "TOS_CHANNEL_ID",
  "1514481328291053578": "VERIFY_REACTION_CHANNEL_ID",
  "1554508568747704462": "VERIFY_REACTION_MESSAGE_ID",
  "1515004842932830330": "ADDITIONAL_REVIEW_CHANNEL_ID",
  "1498482276579803217": "RULES_CHANNEL_ID",
  "1552713196824166520": "TRADE_CHANNEL_ID",
  "1491917954596737074": "BNSIFY_REWARD_CHANNEL_ID",
  "1540730052059332710": "SHARED_VOUCH_CHANNEL_ID"
});

const POSITIONAL_TARGETS = Object.freeze([
  ["1514481328291053578", "MEMBER_JOIN_PING_CHANNEL_IDS", 0],
  ["1566507714191032522", "MEMBER_JOIN_PING_CHANNEL_IDS", 1],
  ["1557460916335935589", "TICKET_PANEL_INFO_CHANNEL_IDS", 0],
  ["1537943320796332052", "TICKET_PANEL_INFO_CHANNEL_IDS", 1],
  ["1549129116454756412", "TICKET_PANEL_INFO_CHANNEL_IDS", 2],
  ["1556789680907747359", "TICKET_PANEL_INFO_CHANNEL_IDS", 3],
  ["1482744741010477086", "THREAD_TICKET_INFO_CHANNEL_IDS", 0],
  ["1482746132021907476", "THREAD_TICKET_INFO_CHANNEL_IDS", 1],
  ["1488956465455693886", "THREAD_TICKET_INFO_CHANNEL_IDS", 2],
  ["1486589366611476541", "THREAD_TICKET_INFO_CHANNEL_IDS", 3],
  ["1486590070818345001", "THREAD_TICKET_INFO_CHANNEL_IDS", 4],
  ["1486590427598688387", "THREAD_TICKET_INFO_CHANNEL_IDS", 5]
]);
const AMBIGUOUS_LEGACY_ROLE_IDS = Object.freeze([
  "1476445098194767905",
  "1476467273102528613",
  "1476450068419706962"
]);

function readIdList(name) {
  return String(process.env[name] || "")
    .split(/[|,\s]+/)
    .map((value) => value.trim())
    .filter((value) => SNOWFLAKE_PATTERN.test(value));
}

function readExplicitIdMap() {
  const entries = String(process.env.MIGRATION_ID_MAP || "")
    .split(/[|,\s]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
  const result = new Map();

  for (const entry of entries) {
    const [fromId, toId] = entry.split(":").map((value) => String(value || "").trim());
    if (!SNOWFLAKE_PATTERN.test(fromId) || !SNOWFLAKE_PATTERN.test(toId)) {
      throw new Error(`Invalid MIGRATION_ID_MAP entry: ${entry}`);
    }
    result.set(fromId, toId);
  }

  return result;
}

function buildIdMap() {
  const result = new Map([[SOURCE_GUILD_ID, TARGET_GUILD_ID]]);

  for (const [oldId, envName] of Object.entries(LEGACY_TARGETS)) {
    const newId = readIdList(envName)[0] || "";
    if (SNOWFLAKE_PATTERN.test(newId)) result.set(oldId, newId);
  }

  for (const [oldId, envName, index] of POSITIONAL_TARGETS) {
    const newId = readIdList(envName)[index];
    if (newId) result.set(oldId, newId);
  }

  for (const [oldId, newId] of readExplicitIdMap()) result.set(oldId, newId);
  return result;
}

function replaceMappedIds(value, idMap) {
  if (typeof value === "string") {
    let next = value;
    for (const [oldId, newId] of idMap) next = next.split(oldId).join(newId);
    return next;
  }
  if (Array.isArray(value)) return value.map((entry) => replaceMappedIds(entry, idMap));
  if (
    !value ||
    typeof value !== "object" ||
    value instanceof Date ||
    Buffer.isBuffer(value) ||
    value._bsontype
  ) {
    return value;
  }

  const next = {};
  for (const [key, entry] of Object.entries(value)) next[key] = replaceMappedIds(entry, idMap);
  return next;
}

function resolveMongoUri() {
  const directUri = String(process.env.MONGODB_URI || "").trim();
  if (!directUri) throw new Error("MONGODB_URI is missing.");
  const password = String(process.env.MONGODB_DB_PASSWORD || "").trim();
  return password ? directUri.replace("<db_password>", encodeURIComponent(password)) : directUri;
}

async function main() {
  if (!SNOWFLAKE_PATTERN.test(SOURCE_GUILD_ID)) throw new Error("MIGRATION_SOURCE_GUILD_ID is missing or invalid.");
  if (!SNOWFLAKE_PATTERN.test(TARGET_GUILD_ID)) throw new Error("GUILD_ID is missing or invalid.");
  if (SOURCE_GUILD_ID === TARGET_GUILD_ID) throw new Error("Source and target guild IDs must be different.");

  const idMap = buildIdMap();
  const client = new MongoClient(resolveMongoUri(), {
    serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true }
  });

  await client.connect();
  try {
    const dbName = String(process.env.MONGODB_DB_NAME || "testslave1234").trim() || "testslave1234";
    const db = client.db(dbName);
    const collectionNames = (await db.listCollections({}, { nameOnly: true }).toArray())
      .map((entry) => entry.name)
      .filter((name) => name !== BACKUP_COLLECTION);
    const plan = [];

    for (const collectionName of collectionNames) {
      const collection = db.collection(collectionName);
      const documents = await collection
        .find({
          $or: [
            { guildId: SOURCE_GUILD_ID },
            { _id: { $in: [...idMap.keys()] } }
          ]
        })
        .toArray();
      for (const original of documents) {
        const migrated = replaceMappedIds(original, idMap);
        if (Object.prototype.hasOwnProperty.call(original, "guildId")) {
          migrated.guildId = TARGET_GUILD_ID;
        }
        plan.push({ collectionName, original, migrated });
      }
    }

    const totals = new Map();
    for (const item of plan) totals.set(item.collectionName, (totals.get(item.collectionName) || 0) + 1);
    const serializedSourceData = JSON.stringify(plan.map((item) => item.original));
    const knownLegacyIds = new Set([
      ...Object.keys(LEGACY_TARGETS),
      ...POSITIONAL_TARGETS.map(([oldId]) => oldId),
      ...AMBIGUOUS_LEGACY_ROLE_IDS
    ]);
    const unresolvedLegacyIds = [...knownLegacyIds].filter(
      (oldId) => serializedSourceData.includes(oldId) && !idMap.has(oldId)
    );

    console.log(`${APPLY_CHANGES ? "Applying" : "Dry run for"} server data transfer ${SOURCE_GUILD_ID} -> ${TARGET_GUILD_ID}`);
    console.log(`Mapped ${idMap.size - 1} configured channel/role/message ID(s).`);
    console.log(`Found ${plan.length} guild-scoped document(s) across ${totals.size} collection(s).`);
    for (const [collectionName, count] of totals) console.log(`- ${collectionName}: ${count}`);
    if (unresolvedLegacyIds.length) {
      console.log(`Unmapped legacy IDs still used by saved data: ${unresolvedLegacyIds.join(", ")}`);
      console.log("Fill their normal placeholders or add old:new pairs to MIGRATION_ID_MAP.");
    }

    if (!APPLY_CHANGES) {
      console.log("No data changed. Fill the new-server placeholders, then run: npm run migrate-server-data -- --apply");
      return;
    }

    if (unresolvedLegacyIds.length) {
      throw new Error("Transfer refused because saved data still contains unmapped legacy IDs.");
    }

    for (const collectionName of totals.keys()) {
      const targetDocumentCount = await db.collection(collectionName).countDocuments(
        { guildId: TARGET_GUILD_ID },
        { limit: 1 }
      );
      if (targetDocumentCount > 0) {
        throw new Error(
          `Target guild data already exists in ${collectionName}. The transfer stopped before making changes.`
        );
      }
    }

    for (const { collectionName, original, migrated } of plan) {
      if (String(original._id) === String(migrated._id)) continue;
      const targetIdentityExists = await db.collection(collectionName).findOne({ _id: migrated._id });
      if (targetIdentityExists) {
        throw new Error(
          `Target identity ${String(migrated._id)} already exists in ${collectionName}. ` +
          "The transfer stopped before making changes."
        );
      }
    }

    const backupBatchId = `${Date.now()}-${SOURCE_GUILD_ID}-${TARGET_GUILD_ID}`;
    const backupCollection = db.collection(BACKUP_COLLECTION);

    for (const { collectionName, original, migrated } of plan) {
      const collection = db.collection(collectionName);
      await backupCollection.insertOne({
        _id: `${backupBatchId}:${collectionName}:${String(original._id)}`,
        batchId: backupBatchId,
        sourceGuildId: SOURCE_GUILD_ID,
        targetGuildId: TARGET_GUILD_ID,
        collectionName,
        original,
        createdAt: new Date()
      });

      await collection.replaceOne({ _id: migrated._id }, migrated, { upsert: true });
      if (String(original._id) !== String(migrated._id)) {
        await collection.deleteOne({ _id: original._id, guildId: SOURCE_GUILD_ID });
      }
    }

    console.log(`Transferred ${plan.length} document(s). Backup batch: ${backupBatchId}`);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(`[ServerTransfer] ${error?.stack || error}`);
  process.exitCode = 1;
});
