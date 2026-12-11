import UiText from "@/components/i18n/LocalizedText";
import { i18n as uiI18n, useTranslation as useUiTranslation, toUiText as uiTextValue } from "@/i18n";
import { useState, type ReactNode } from "react";
import { useRouteFields } from "./useRouteFields";
import { EntityList, useEntityListHost, type EntityCollection } from "./EntityList";

export interface DirectoryRow { id: string; label: string; description?: string | null; group?: string; disabled?: boolean }
interface DirectoryProps extends EntityCollection {
  rows: DirectoryRow[];
  onSelect: (id: string) => void;
  onClear?: () => void;
  pending?: boolean;
  error?: boolean;
  retry?: () => void;
  tools?: ReactNode;
  disabled?: boolean;
  empty?: string;
  inline?: ReactNode;
}

export function DirectoryRows({ rows, selection, onSelect, disabled }: Pick<DirectoryProps, "rows" | "selection" | "onSelect" | "disabled">) {
  useUiTranslation("workspace");
  return rows.map((row, i) => <div key={row.id}>
    {row.group && row.group !== rows[i - 1]?.group && <div className="mac-list-label">{row.group}</div>}
    <button type="button" className={'mac-list-row mac-detail-row' + (row.id === selection ? ' is-selected' : '')}
      aria-current={row.id === selection || undefined} disabled={disabled || row.disabled} onClick={() => onSelect(row.id)}>
      <strong>{row.label}</strong>{row.description && <small>{row.description}</small>}
    </button>
  </div>);
}

function SearchableDirectory(props: DirectoryProps) {
  useUiTranslation("workspace");
  const [search, setSearch] = useState("");
  const needle = search.trim().toLocaleLowerCase();
  const visible = props.rows.filter(row => [row.label, row.description, row.group].some(value => value?.toLocaleLowerCase().includes(needle)));
  return <EntityList {...props} tools={<><input type="search" aria-label={uiI18n.t("searchLoaded", {ns: "workspace", title: uiTextValue((props.title), "template")})} placeholder={uiI18n.t("searchLoaded", {ns: "workspace", title: uiTextValue((props.title), "template")})} value={search} onChange={e => setSearch(e.target.value)}/>{props.tools}</>}>
    {props.pending ? <p role="status"><UiText namespace="workspace" messageKey="loadingCollection" values={{title: (props.title)}} /></p> : props.error ? <p role="alert">{uiI18n.t("loadFailed", {ns: "workspace"})}{props.retry && <button onClick={props.retry}>{uiI18n.t("reload", {ns: "manuscript"})}</button>}</p> :
      visible.length ? <DirectoryRows {...props} rows={visible}/> : <p className="mac-list-message">{needle ? uiI18n.t("noMatches", {ns: "workspace"}) : props.empty ?? uiI18n.t("emptyCollection", {ns: "workspace", title: uiTextValue((props.title), "template")})}</p>}
  </EntityList>;
}

/** Search belongs to this collection, independent of the currently selected row. */
export function EntityDirectory(props: DirectoryProps) {
  useUiTranslation("workspace");
  const host = useEntityListHost();
  if (!host) return <>{props.inline}</>;
  const unavailable = props.onClear && props.selection && !props.pending && !props.error
    && !props.rows.some(row => row.id === props.selection);
  return <><SearchableDirectory key={props.collection} {...props}/>
    {unavailable && <p role="status">{(uiI18n.t("noSelection", {ns: "workspace"}) + " ")}<button onClick={props.onClear}>{uiI18n.t("currentBackToTheList", {ns: "outlines"})}</button></p>}
  </>;
}

/** A collection with list-only projections can resolve an ID only inside its own rows. */
export function useDirectorySelection(field: string, rows: readonly {id: string}[]) {
  const host = useEntityListHost();
  const [params, update] = useRouteFields();
  const selection = params.get(field) ?? (host && !host.narrow ? rows[0]?.id ?? null : null);
  return {
    host, selection,
    onSelect: (id: string) => update({[field]: id}),
    onClear: () => update({[field]: null}, true),
    includes: (id: string) => !host || id === selection,
  };
}
