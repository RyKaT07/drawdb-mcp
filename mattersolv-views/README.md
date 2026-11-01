# MatterSolv ER views

ชุดมุมมองสำหรับอ่าน ER Diagram แยกตามบริบท โดยไฟล์ต้นฉบับเต็มยังอยู่ที่ `../mattersolv-phase0.ddb` และเป็น source of truth

| View | Diagram | Tables | Relationships |
| --- | --- | ---: | ---: |
| overview | [Open .ddb](./mattersolv-overview.ddb) | 15 | 25 |
| auth | [Open .ddb](./mattersolv-auth.ddb) | 10 | 9 |
| tenant-authorization | [Open .ddb](./mattersolv-tenant-authorization.ddb) | 11 | 17 |
| people-hr | [Open .ddb](./mattersolv-people-hr.ddb) | 8 | 12 |
| platform-billing | [Open .ddb](./mattersolv-platform-billing.ddb) | 10 | 10 |
| clients | [Open .ddb](./mattersolv-clients.ddb) | 6 | 5 |
| calendar | [Open .ddb](./mattersolv-calendar.ddb) | 11 | 12 |
| tasks | [Open .ddb](./mattersolv-tasks.ddb) | 10 | 14 |
| quotations | [Open .ddb](./mattersolv-quotations.ddb) | 15 | 22 |
| matters | [Open .ddb](./mattersolv-matters.ddb) | 18 | 34 |
| documents | [Open .ddb](./mattersolv-documents.ddb) | 15 | 35 |
| client-billing | [Open .ddb](./mattersolv-client-billing.ddb) | 24 | 49 |

## การเปิดใน drawDB MCP

เลือกไฟล์ที่ต้องการแล้วรัน:

```bash
npm run serve -- --file mattersolv-views/mattersolv-overview.ddb
```

ไฟล์ `.dbml` และ `.mmd` ที่ชื่อเดียวกันสร้างไว้สำหรับ dbdiagram.io และ Mermaid ตามลำดับ

สร้างไฟล์ชุดนี้ใหม่หลังแก้ Full ER ด้วยคำสั่ง:

```bash
node scripts/generate-module-views.mjs
```
