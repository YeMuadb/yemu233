/**
 * Data access layer.
 *
 * The five JSON files under /data are read ONCE at startup and indexed in
 * memory. Raw records are mapped to the GraphQL-facing shape below so that
 * resolvers stay small. The original JSON files are never modified.
 *
 * JSON      ->  GraphQL
 * ------------------------
 * trigger   ->  triggerId
 * responses ->  responseIds
 * preActions + actions + postActions -> actionIds
 * parents   ->  parentIds   (parents are stored as compositeIds, not node _ids)
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');

function readJSON(filename) {
  const filePath = path.join(DATA_DIR, filename);
  try {
    return JSON.parse(readFileSync(filePath, 'utf-8'));
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new Error(
        `Missing datasource file: ${filePath}. All five JSON files under /data are required.`
      );
    }
    throw new Error(`Invalid JSON in ${filePath}: ${err.message}`);
  }
}

function dedupe(ids) {
  return [...new Set(ids)];
}

// ---- Mapping functions (raw JSON -> GraphQL-facing object) -----------------

function mapNode(raw) {
  if (!raw) return null;
  return {
    _id: raw._id,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt ?? null,
    name: raw.name,
    description: raw.description ?? null,
    root: raw.root ?? null,
    compositeId: raw.compositeId ?? null,
    global: raw.global ?? null,
    // Not present in the datasource; the schema keeps them nullable.
    priority: null,
    colour: null,
    triggerId: raw.trigger ?? null,
    responseIds: raw.responses ?? [],
    // The datasource stores actions under preActions / actions / postActions.
    actionIds: dedupe([
      ...(raw.preActions ?? []),
      ...(raw.actions ?? []),
      ...(raw.postActions ?? []),
    ]),
    parentIds: raw.parents ?? [],
  };
}

function mapTrigger(raw) {
  if (!raw) return null;
  return {
    _id: raw._id,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt ?? null, // trigger.json has no updatedAt
    name: raw.name,
    description: raw.description ?? null,
    functionString: raw.functionString ?? null,
    resourceTemplateId: raw.resourceTemplateId ?? null,
  };
}

function mapAction(raw) {
  if (!raw) return null;
  return {
    _id: raw._id,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt ?? null,
    name: raw.name,
    description: raw.description ?? null,
    functionString: raw.functionString ?? null,
    resourceTemplateId: raw.resourceTemplateId ?? null,
  };
}

function mapResponse(raw) {
  if (!raw) return null;
  return {
    _id: raw._id,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt ?? null,
    name: raw.name,
    description: raw.description ?? null,
    platforms: raw.platforms ?? [],
  };
}

function mapResourceTemplate(raw) {
  if (!raw) return null;
  return {
    _id: raw._id,
    // Two trigger-type templates in the datasource have no createdAt but do
    // have updatedAt; the schema requires createdAt (Long!). Fall back to
    // updatedAt rather than violating the non-null field.
    createdAt: raw.createdAt ?? raw.updatedAt ?? null,
    updatedAt: raw.updatedAt ?? null,
    name: raw.name,
    description: raw.description ?? null,
    schema: raw.schema ?? null,
    integrationId: raw.integrationId ?? null,
    functionString: raw.functionString ?? null,
    key: raw.key ?? null,
  };
}

// ---- Load + index (runs once at server startup) ----------------------------

const nodes = readJSON('node.json').map(mapNode);
const triggers = readJSON('trigger.json').map(mapTrigger);
const actions = readJSON('action.json').map(mapAction);
const responses = readJSON('response.json').map(mapResponse);
const resourceTemplates = readJSON('resourceTemplate.json').map(mapResourceTemplate);

const nodeMap = new Map(nodes.map((n) => [n._id, n]));
const triggerMap = new Map(triggers.map((t) => [t._id, t]));
const actionMap = new Map(actions.map((a) => [a._id, a]));
const responseMap = new Map(responses.map((r) => [r._id, r]));
const resourceTemplateMap = new Map(resourceTemplates.map((rt) => [rt._id, rt]));

// Node.parents in the datasource stores compositeIds, not node _ids.
const nodeByCompositeId = new Map(
  nodes.filter((n) => n.compositeId).map((n) => [n.compositeId, n])
);

// ---- Lookup functions ------------------------------------------------------

export function findNodeById(id) {
  if (id == null) return null;
  return nodeMap.get(id) ?? null;
}

export function findActionById(id) {
  if (id == null) return null;
  return actionMap.get(id) ?? null;
}

export function findTriggerById(id) {
  if (id == null) return null;
  return triggerMap.get(id) ?? null;
}

export function findResponseById(id) {
  if (id == null) return null;
  return responseMap.get(id) ?? null;
}

export function findResourceTemplateById(id) {
  if (id == null) return null;
  return resourceTemplateMap.get(id) ?? null;
}

export function findActionsByIds(ids) {
  return (ids ?? []).map(findActionById).filter(Boolean);
}

export function findResponsesByIds(ids) {
  return (ids ?? []).map(findResponseById).filter(Boolean);
}

/**
 * Resolves parent compositeIds to NodeObject instances.
 * Missing parents are filtered out instead of crashing the server.
 */
export function findNodesByCompositeIds(compositeIds) {
  return (compositeIds ?? [])
    .map((id) => nodeByCompositeId.get(id) ?? null)
    .filter(Boolean);
}
