import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import { Validator } from "jsonschema";

import { ddbSchema } from "../src/vendor/data/schemas.js";
import { toDBML } from "../src/vendor/utils/exportAs/dbml.js";
import { jsonToMermaid } from "../src/vendor/utils/exportAs/mermaid.js";

const root = resolve(import.meta.dirname, "..");
const sourcePath = resolve(root, "mattersolv-phase0.ddb");
const outputDir = resolve(root, "mattersolv-views");
const source = JSON.parse(await readFile(sourcePath, "utf8"));

const TABLE_WIDTH = 200;
const HEADER_HEIGHT = 58;
const FIELD_HEIGHT = 36;
const X_GAP = 90;
const Y_GAP = 80;
const AREA_PAD = 70;

const moduleConfig = [
  { area: "Django Authentication", slug: "auth", references: ["tenants", "tenant_users"] },
  { area: "Tenant & Authorization", slug: "tenant-authorization", references: ["auth_user", "plans"] },
  { area: "People & HR", slug: "people-hr", references: ["tenants", "auth_user", "tenant_users"] },
  { area: "Plans & Billing", slug: "platform-billing", references: ["tenants"] },
  { area: "Clients", slug: "clients", references: ["tenants", "tenant_users"] },
  {
    area: "Calendar",
    slug: "calendar",
    references: ["tenants", "tenant_users", "clients", "matters", "documents"],
  },
  {
    area: "Tasks",
    slug: "tasks",
    references: ["tenants", "tenant_users", "clients", "matters", "documents"],
  },
  {
    area: "Quotations",
    slug: "quotations",
    references: [
      "tenants",
      "tenant_users",
      "clients",
      "client_contacts",
      "matters",
      "documents",
      "document_templates",
    ],
  },
  {
    area: "Matters",
    slug: "matters",
    references: [
      "tenants",
      "tenant_users",
      "clients",
      "tasks",
      "calendar_events",
      "quotations",
      "documents",
    ],
  },
  {
    area: "Documents",
    slug: "documents",
    references: [
      "tenants",
      "tenant_users",
      "clients",
      "client_contacts",
      "matters",
      "quotations",
    ],
  },
  {
    area: "Client Billing",
    slug: "client-billing",
    references: [
      "tenants",
      "tenant_users",
      "clients",
      "matters",
      "quotations",
      "quotation_items",
      "quotation_milestones",
      "documents",
      "time_entries",
      "tasks",
    ],
  },
];

const tableById = new Map(source.tables.map((table) => [table.id, table]));
const tableByName = new Map(source.tables.map((table) => [table.name, table]));

function tablesInArea(areaName) {
  const area = source.subjectAreas.find((candidate) => candidate.name === areaName);
  if (!area) throw new Error(`Unknown subject area: ${areaName}`);
  return source.tables.filter(
    (table) =>
      table.x >= area.x &&
      table.y >= area.y &&
      table.x < area.x + area.width &&
      table.y < area.y + area.height,
  );
}

function relationshipFieldName(relationship, side) {
  const table = tableById.get(relationship[`${side}TableId`]);
  return table?.fields.find((field) => field.id === relationship[`${side}FieldId`])?.name;
}

function isCrossModuleNoise(relationship, ownIds) {
  const isCross = ownIds.has(relationship.startTableId) !== ownIds.has(relationship.endTableId);
  if (!isCross) return false;
  const names = [
    relationshipFieldName(relationship, "start"),
    relationshipFieldName(relationship, "end"),
  ];
  return names.some((name) => ["tenant_id", "created_by", "updated_by", "deleted_by"].includes(name));
}

function clone(value) {
  return structuredClone(value);
}

function trimReferenceTable(table, relationships) {
  const requiredIds = new Set(
    relationships.flatMap((relationship) => {
      const ids = [];
      if (relationship.startTableId === table.id) ids.push(relationship.startFieldId);
      if (relationship.endTableId === table.id) ids.push(relationship.endFieldId);
      return ids;
    }),
  );
  const preferredNames = new Set([
    "id",
    "public_id",
    "name",
    "title",
    "email",
    "slug",
    "client_number",
    "matter_number",
    "document_number",
    "quotation_number",
    "invoice_number",
    "task_number",
  ]);
  const fields = table.fields.filter(
    (field) => field.primary || requiredIds.has(field.id) || preferredNames.has(field.name),
  );
  const allowedNames = new Set(fields.map((field) => field.name));
  return {
    ...clone(table),
    fields,
    indices: (table.indices ?? []).filter((index) => index.fields.every((field) => allowedNames.has(field))),
    uniqueConstraints: (table.uniqueConstraints ?? []).filter((constraint) =>
      constraint.fields.every((field) => allowedNames.has(field)),
    ),
    color: "#94a3b8",
    comment: `External reference from the ${table.name} module. Open that module view for all columns.`,
  };
}

function tableHeight(table) {
  return HEADER_HEIGHT + table.fields.length * FIELD_HEIGHT;
}

function placeGrid(tables, { x, y, columns }) {
  let currentY = y;
  for (let offset = 0; offset < tables.length; offset += columns) {
    const row = tables.slice(offset, offset + columns);
    const rowHeight = Math.max(...row.map(tableHeight), 0);
    row.forEach((table, index) => {
      table.x = x + index * (TABLE_WIDTH + X_GAP);
      table.y = currentY;
    });
    currentY += rowHeight + Y_GAP;
  }
  return currentY;
}

function makeArea(id, name, color, x, y, tables, columns) {
  const right = Math.max(...tables.map((table) => table.x + TABLE_WIDTH), x + TABLE_WIDTH);
  const bottom = Math.max(...tables.map((table) => table.y + tableHeight(table)), y + HEADER_HEIGHT);
  return {
    id,
    name,
    x: x - AREA_PAD,
    y: y - AREA_PAD,
    width: right - x + AREA_PAD * 2,
    height: bottom - y + AREA_PAD * 2,
    color,
  };
}

function makeModuleView(config, index) {
  const originalArea = source.subjectAreas.find((area) => area.name === config.area);
  const ownOriginal = tablesInArea(config.area);
  const ownIds = new Set(ownOriginal.map((table) => table.id));
  const referenceOriginal = config.references
    .map((name) => tableByName.get(name))
    .filter(Boolean)
    .filter((table) => !ownIds.has(table.id));
  const includedIds = new Set([...ownOriginal, ...referenceOriginal].map((table) => table.id));
  const relationships = source.relationships
    .filter(
      (relationship) =>
        includedIds.has(relationship.startTableId) &&
        includedIds.has(relationship.endTableId) &&
        (ownIds.has(relationship.startTableId) || ownIds.has(relationship.endTableId)),
    )
    .filter(
      (relationship) => config.area === "Tenant & Authorization" || !isCrossModuleNoise(relationship, ownIds),
    )
    .map(clone);

  const own = ownOriginal.map(clone).sort((a, b) => a.name.localeCompare(b.name));
  const refs = referenceOriginal
    .map((table) => trimReferenceTable(table, relationships))
    .sort((a, b) => a.name.localeCompare(b.name));
  const startX = 100;
  const startY = 300;
  const ownColumns = own.length <= 6 ? 3 : 4;
  const ownBottom = placeGrid(own, { x: startX, y: startY, columns: ownColumns });
  const ownArea = makeArea(0, config.area, originalArea.color, startX, startY, own, ownColumns);

  const areas = [ownArea];
  if (refs.length) {
    const refsY = ownBottom + 140;
    const refColumns = Math.min(5, refs.length);
    placeGrid(refs, { x: startX, y: refsY, columns: refColumns });
    areas.push(makeArea(1, "External References", "#f1f5f9", startX, refsY, refs, refColumns));
  }

  return {
    title: `MatterSolv — ${config.area}`,
    database: source.database,
    tables: [...own, ...refs],
    relationships,
    notes: [
      {
        id: 0,
        title: `วิธีอ่านมุมมอง ${config.area}`,
        content:
          "• ตารางสีของโมดูลแสดงคอลัมน์ครบถ้วน\n" +
          "• ตารางสีเทาเป็น External Reference และแสดงเฉพาะคอลัมน์สำคัญ\n" +
          "• ซ่อนเส้น tenant_id และ created_by/updated_by ที่ซ้ำ เพื่อให้เห็น Business Relationship ชัดขึ้น\n" +
          "• Foreign Key ทั้งหมดยังคงอยู่ใน mattersolv-phase0.ddb ซึ่งเป็น Full ER",
        x: 30,
        y: 25,
        color: "#fef3c7",
        width: 1160,
        height: 178,
      },
    ],
    enums: clone(source.enums ?? []),
    types: clone(source.types ?? []),
    subjectAreas: areas,
  };
}

const overviewGroups = [
  {
    name: "Foundation",
    color: "#ede9fe",
    tables: ["tenants", "tenant_users", "employees", "subscriptions", "audit_events"],
  },
  {
    name: "Case Management",
    color: "#d1fae5",
    tables: ["clients", "matter_clients", "matters", "tasks", "calendar_events", "documents"],
  },
  {
    name: "Commercial Flow",
    color: "#ffedd5",
    tables: ["quotations", "sales_orders", "invoices", "payments"],
  },
];

function makeOverview() {
  const selectedOriginal = overviewGroups.flatMap((group) =>
    group.tables.map((name) => {
      const table = tableByName.get(name);
      if (!table) throw new Error(`Overview table not found: ${name}`);
      return table;
    }),
  );
  const selectedIds = new Set(selectedOriginal.map((table) => table.id));
  const overviewCandidates = source.relationships.filter((relationship) => {
    if (!selectedIds.has(relationship.startTableId) || !selectedIds.has(relationship.endTableId)) return false;
    const names = [
      relationshipFieldName(relationship, "start"),
      relationshipFieldName(relationship, "end"),
    ];
    const tenantLink =
      tableById.get(relationship.startTableId)?.name === "tenants" ||
      tableById.get(relationship.endTableId)?.name === "tenants";
    const keepTenantLink = ["tenant_users", "subscriptions", "audit_events"].some((name) => {
      const id = tableByName.get(name)?.id;
      return relationship.startTableId === id || relationship.endTableId === id;
    });
    if (tenantLink && !keepTenantLink) return false;
    const touchesEmployee =
      tableById.get(relationship.startTableId)?.name === "employees" ||
      tableById.get(relationship.endTableId)?.name === "employees";
    if (!touchesEmployee && names.some((name) => name?.endsWith("_tenant_user_id"))) return false;
    return !names.some((name) => ["created_by", "updated_by", "deleted_by"].includes(name));
  });
  // The overview communicates the domain flow, so one representative edge per
  // table pair is enough. Composite tenant-scoped FKs remain in the module/full views.
  const seenPairs = new Set();
  const businessRelationships = overviewCandidates.filter((relationship) => {
    const pair = [String(relationship.startTableId), String(relationship.endTableId)].sort().join("::");
    if (seenPairs.has(pair)) return false;
    seenPairs.add(pair);
    return true;
  });
  const tables = selectedOriginal.map((table) => trimReferenceTable(table, businessRelationships));
  const outputGroups = [];
  let currentY = 300;
  for (let index = 0; index < overviewGroups.length; index += 1) {
    const group = overviewGroups[index];
    const groupTables = group.tables.map((name) => tables.find((table) => table.name === name));
    const columns = group.name === "Commercial Flow" ? 4 : groupTables.length;
    const bottom = placeGrid(groupTables, { x: 100, y: currentY, columns });
    outputGroups.push(makeArea(index, group.name, group.color, 100, currentY, groupTables, columns));
    currentY = bottom + 140;
  }
  return {
    title: "MatterSolv — System Overview",
    database: source.database,
    tables,
    relationships: businessRelationships.map(clone),
    notes: [
      {
        id: 0,
        title: "MatterSolv System Overview",
        content:
          "• อ่านจาก Foundation → Case Management → Commercial Flow\n" +
          "• แสดงเฉพาะ Entity และ Business Relationship หลัก ไม่ใช่รายละเอียดทุก Foreign Key\n" +
          "• เปิดไฟล์รายโมดูลเพื่อดูทุกตารางและคอลัมน์ของโมดูลนั้น\n" +
          "• เปิด mattersolv-phase0.ddb เมื่อต้องการตรวจสอบ Full ER ทั้งระบบ",
        x: 30,
        y: 25,
        color: "#dbeafe",
        width: 1360,
        height: 178,
      },
    ],
    enums: clone(source.enums ?? []),
    types: clone(source.types ?? []),
    subjectAreas: outputGroups,
  };
}

function validateDiagram(diagram, filename) {
  const result = new Validator().validate(diagram, ddbSchema);
  if (result.errors.length) {
    throw new Error(`${filename}: schema errors:\n${result.errors.map((error) => error.stack).join("\n")}`);
  }
  const tableIds = new Set(diagram.tables.map((table) => table.id));
  const fieldIds = new Map(diagram.tables.map((table) => [table.id, new Set(table.fields.map((field) => field.id))]));
  for (const relationship of diagram.relationships) {
    if (!tableIds.has(relationship.startTableId) || !tableIds.has(relationship.endTableId)) {
      throw new Error(`${filename}: dangling relationship ${relationship.name}`);
    }
    if (
      !fieldIds.get(relationship.startTableId)?.has(relationship.startFieldId) ||
      !fieldIds.get(relationship.endTableId)?.has(relationship.endFieldId)
    ) {
      throw new Error(`${filename}: relationship field missing for ${relationship.name}`);
    }
  }
}

async function writeView(filename, diagram) {
  validateDiagram(diagram, filename);
  const base = resolve(outputDir, filename);
  await writeFile(`${base}.ddb`, `${JSON.stringify(diagram, null, 2)}\n`, "utf8");
  await writeFile(`${base}.dbml`, `${toDBML(diagram)}\n`, "utf8");
  await writeFile(`${base}.mmd`, `${jsonToMermaid(diagram)}\n`, "utf8");
  return {
    filename,
    tables: diagram.tables.length,
    relationships: diagram.relationships.length,
  };
}

await mkdir(outputDir, { recursive: true });
const results = [];
results.push(await writeView("mattersolv-overview", makeOverview()));
for (let index = 0; index < moduleConfig.length; index += 1) {
  const config = moduleConfig[index];
  results.push(await writeView(`mattersolv-${config.slug}`, makeModuleView(config, index)));
}

const rows = results
  .map(
    ({ filename, tables, relationships }) =>
      `| ${filename.replace("mattersolv-", "")} | [Open .ddb](./${filename}.ddb) | ${tables} | ${relationships} |`,
  )
  .join("\n");
const readme = `# MatterSolv ER views

ชุดมุมมองสำหรับอ่าน ER Diagram แยกตามบริบท โดยไฟล์ต้นฉบับเต็มยังอยู่ที่ \`../mattersolv-phase0.ddb\` และเป็น source of truth

| View | Diagram | Tables | Relationships |
| --- | --- | ---: | ---: |
${rows}

## การเปิดใน drawDB MCP

เลือกไฟล์ที่ต้องการแล้วรัน:

\`\`\`bash
npm run serve -- --file mattersolv-views/mattersolv-overview.ddb
\`\`\`

ไฟล์ \`.dbml\` และ \`.mmd\` ที่ชื่อเดียวกันสร้างไว้สำหรับ dbdiagram.io และ Mermaid ตามลำดับ

สร้างไฟล์ชุดนี้ใหม่หลังแก้ Full ER ด้วยคำสั่ง:

\`\`\`bash
node scripts/generate-module-views.mjs
\`\`\`
`;
await writeFile(resolve(outputDir, "README.md"), readme, "utf8");

for (const result of results) {
  console.log(`${result.filename}: ${result.tables} tables, ${result.relationships} relationships`);
}
