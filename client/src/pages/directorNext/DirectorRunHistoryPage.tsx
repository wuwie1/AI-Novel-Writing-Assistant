import { EntityDirectory, useEntityListHost, useRouteFields } from "@/platform";
import UiText from "@/components/i18n/LocalizedText";
import { i18n as uiI18n, useTranslation as useUiTranslation, toUiText as uiTextValue } from "@/i18n";
import {InvocationUsageList} from "@/components/directorNext/usage";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { listDirectorRuns, listLegacyDirectorRuns } from "@/api/directorNext";
import { queryKeys } from "@/api/queryKeys";
import { Button } from "@/components/ui/button";
import {directorPollInterval} from "./polling";

export default function DirectorRunHistoryPage() {
  useUiTranslation("directorNext");
  const host = useEntityListHost();
  const [params, update] = useRouteFields();
  const [webAttention, setWebAttention] = useState(false);
  const needsAttention = host ? params.get("attention") === "1" : webAttention;
  const setNeedsAttention = (value:boolean) => host ? update({ attention:value ? "1" : null }, true) : setWebAttention(value);
  const query = useQuery({ queryKey: queryKeys.directorNext.runs(needsAttention,50), queryFn: () => listDirectorRuns({ needsAttention, limit: 50 }), retry: false, refetchInterval: state => directorPollInterval(state.state.error,state.state.errorUpdateCount) });
  const legacy = useQuery({queryKey:["legacyDirectorHistory"],queryFn:listLegacyDirectorRuns,retry:false});
  const current = query.data?.data ?? [];
  const previous = legacy.data?.data ?? [];
  const rows = [...current.map(r => ({ id:"v2:"+r.runId, label:r.headline, description:r.progressLabel, group:"导演运行" })),
    ...(needsAttention ? [] : previous.map(r => ({ id:"v1:"+r.runId, label:r.headline, description:r.statusLabel, group:"历史创作" })))];
  const run = params.get("runId");
  const old = params.get("version") === "v1";
  const controls = <><label><input type="checkbox" checked={needsAttention} onChange={e => setNeedsAttention(e.target.checked)}/> {(" " + uiI18n.t("onlyNeedsAttention", {ns: "directorNext"}))}</label>
    <Button variant="ghost" disabled={query.isFetching} onClick={() => {void query.refetch();void legacy.refetch();}}>{uiI18n.t("refreshRecords", {ns: "directorNext"})}</Button></>;
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap justify-between gap-4 border-b border-border/60 pb-5">
        <div><h1 className="text-2xl font-semibold">{uiI18n.t("directorRunHistoryTitle", {ns: "directorNext"})}</h1><p className="mt-2 text-sm text-muted-foreground">{uiI18n.t("runHistoryDescription", {ns: "directorNext"})}</p></div>
        <Button asChild variant="outline"><Link to="/lab/director/preview">{uiI18n.t("viewStatusPreview", {ns: "directorNext"})}</Link></Button>
      </header>
      <EntityDirectory collection="director-runs" title={uiI18n.t("directorRunHistoryTitle", {ns: "directorNext"})} selection={run ? (old ? "v1:" : "v2:")+run : null}
        rows={rows} tools={controls} pending={query.isPending} error={query.isError && !rows.length} retry={() => void query.refetch()}
        onSelect={id => update({runId:id.slice(3),version:id.startsWith("v1:") ? "v1" : null})} inline={<div>{controls}</div>}/>
      {host && !run && <p>{uiI18n.t("selectDirectorRun", {ns: "workspace"})}</p>}
      {legacy.isError && !needsAttention && <p role="alert">{uiI18n.t("historyUnavailable", {ns: "workspace"})}<button onClick={() => void legacy.refetch()}>{uiI18n.t("reload", {ns: "manuscript"})}</button></p>}
      {host && run && !(old ? previous : current).some(r=>r.runId===run) && !query.isFetching && !legacy.isFetching && <p>{uiI18n.t("recordOutsideRange", {ns: "workspace"})}<button onClick={() => update({ runId:null,version:null,attention:null },true)}>{uiI18n.t("allRecords", {ns: "workspace"})}</button></p>}
      {query.data?.warnings?.length ? <p role="status" className="text-sm text-muted-foreground"><UiText namespace="directorNext" messageKey="unreadableRecordsWarning" values={{length: (query.data.warnings.length)}} /></p> : null}
      {query.isLoading ? <p className="text-sm text-muted-foreground">{uiI18n.t("loadingRunHistory", {ns: "directorNext"})}</p> : query.isError ? <p role="alert" className="text-sm text-destructive">{query.error instanceof Error ? query.error.message : uiI18n.t("loadFailedRetry", {ns: "directorNext"})}</p> : !query.data?.data?.length ? <p className="py-8 text-sm text-muted-foreground">{uiI18n.t("noMatchingRecords", {ns: "directorNext"})}</p> : (
        <ul className="divide-y divide-border/60">{current.filter(r => !host || (!old && r.runId === run)).map((record) => <li key={record.runId} className="flex flex-wrap items-start justify-between gap-4 py-5"><div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground">{record.statusLabel} · {record.progressLabel}</p><p className="mt-1 text-sm font-medium">{record.headline}</p>{record.detail ? <p className="mt-2 text-sm text-muted-foreground">{record.detail}</p> : null}<InvocationUsageList runId={record.runId}/></div><Button asChild variant="ghost" size="sm"><Link to={record.directorRoute}>{uiI18n.t("openNovelDirectorWorkspace", {ns: "directorNext"})}</Link></Button></li>)}</ul>
      )}
      {(!needsAttention || (host && old)) && previous.some(r => !host || (old && r.runId === run)) ? <section className="border-t border-border/60 pt-5"><h2 className="text-sm font-semibold">{uiI18n.t("legacyCreations", {ns: "directorNext"})}</h2><ul className="divide-y divide-border/50">{previous.filter(r => !host || old && r.runId === run).map(record=><li key={record.runId} className="flex items-center justify-between gap-3 py-4"><div><p className="text-xs text-muted-foreground">{record.statusLabel} · {record.progressLabel}</p><p className="mt-1 text-sm">{record.headline}</p></div><Button asChild variant="ghost" size="sm"><Link to={record.sourceRoute}>{uiI18n.t("openNovel", {ns: "directorNext"})}</Link></Button></li>)}</ul></section>:null}
    </div>
  );
}
