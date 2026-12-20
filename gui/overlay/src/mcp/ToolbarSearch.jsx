import { useMemo, useState } from "react";
import { Select } from "@douyinfe/semi-ui";
import { IconSearch } from "@douyinfe/semi-icons";
import { useTranslation } from "react-i18next";
import { useDiagram, useSelect, useSettings, useTransform } from "../hooks";
import { ObjectType } from "../data/constants";
import { getTableCenter } from "../utils/utils";

/**
 * Toolbar search: type a table or column name, pick it, and the canvas centers
 * on that table and selects it. Columns are only listed once something is typed,
 * so the empty dropdown stays a short list of tables.
 */
export default function ToolbarSearch() {
  const { tables } = useDiagram();
  const { setSelectedElement } = useSelect();
  const { setTransform } = useTransform();
  const { settings } = useSettings();
  const { t } = useTranslation();
  const [query, setQuery] = useState("");

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = tables.filter((tb) => !tb.hidden);
    const byTable = visible
      .filter((tb) => tb.name.toLowerCase().includes(q))
      .map((tb) => ({ value: `${tb.id}`, label: tb.name }));
    if (!q) return byTable;
    const byColumn = visible.flatMap((tb) =>
      (tb.fields ?? [])
        .filter((f) => f.name.toLowerCase().includes(q))
        .map((f) => ({ value: `${tb.id}:${f.id}`, label: `${tb.name}.${f.name}` })),
    );
    return [...byTable, ...byColumn];
  }, [tables, query]);

  return (
    <Select
      filter
      remote
      onSearch={setQuery}
      value={null}
      placeholder={t("search")}
      prefix={<IconSearch />}
      optionList={options}
      emptyContent={<div className="p-3">{t("not_found")}</div>}
      style={{ width: 180 }}
      dropdownStyle={{ maxHeight: 400, overflow: "auto" }}
      onChange={(value) => {
        const tableId = `${value}`.split(":")[0];
        const table = tables.find((tb) => `${tb.id}` === tableId);
        if (!table) return;
        setTransform({ pan: getTableCenter(table, settings.showComments) });
        setSelectedElement((prev) => ({ ...prev, element: ObjectType.TABLE, id: table.id, open: false }));
        setQuery("");
      }}
    />
  );
}
