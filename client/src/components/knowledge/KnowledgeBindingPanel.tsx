import UiText from "@/components/i18n/LocalizedText";
import { EntityDirectory, useDirectorySelection } from "@/platform";
import { Link } from "react-router-dom";
import { i18n as uiI18n, useTranslation as useUiTranslation, toUiText as uiTextValue } from "@/i18n";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { queryKeys } from "@/api/queryKeys";
import {
  getNovelKnowledgeDocuments,
  getWorldKnowledgeDocuments,
  updateNovelKnowledgeDocuments,
  updateWorldKnowledgeDocuments,
} from "@/api/knowledge";
import KnowledgeDocumentPicker from "./KnowledgeDocumentPicker";

interface KnowledgeBindingPanelProps {
  targetType: "novel" | "world";
  targetId: string;
  title?: string;
  showDirectory?: boolean;
}

export default function KnowledgeBindingPanel(props: KnowledgeBindingPanelProps) {
  useUiTranslation("knowledge");
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const bindingsQuery = useQuery({
    queryKey: props.targetType === "novel"
      ? queryKeys.novelsKnowledge.bindings(props.targetId)
      : queryKeys.worlds.knowledgeDocuments(props.targetId),
    queryFn: () => (
      props.targetType === "novel"
        ? getNovelKnowledgeDocuments(props.targetId)
        : getWorldKnowledgeDocuments(props.targetId)
    ),
    enabled: Boolean(props.targetId),
  });

  useEffect(() => {
    setSelectedIds((bindingsQuery.data?.data ?? []).map((item) => item.id));
  }, [bindingsQuery.data?.data]);

  const saveMutation = useMutation({
    mutationFn: () => (
      props.targetType === "novel"
        ? updateNovelKnowledgeDocuments(props.targetId, selectedIds)
        : updateWorldKnowledgeDocuments(props.targetId, selectedIds)
    ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: props.targetType === "novel"
          ? queryKeys.novelsKnowledge.bindings(props.targetId)
          : queryKeys.worlds.knowledgeDocuments(props.targetId),
      });
    },
  });

  const bound = bindingsQuery.data?.data ?? [];
  const directory = useDirectorySelection("assetId", bound);
  const current = bound.find(doc => doc.id === directory.selection);
  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="text-sm font-medium">{props.title ?? uiI18n.t("referenceKnowledge", {ns: "knowledge"})}</div>
      {props.showDirectory && <EntityDirectory collection={`world:${props.targetId}:references`} title={uiI18n.t("boundMaterials", {ns: "workspace"})} {...directory}
        rows={bound.map(doc => ({id: doc.id, label: doc.title, description: `v${doc.activeVersionNumber}`}))}
        pending={bindingsQuery.isLoading} error={bindingsQuery.isError} retry={() => void bindingsQuery.refetch()}/>}
      {props.showDirectory && directory.host && current && <Link to={`/knowledge?${new URLSearchParams({documentId: current.id})}`}><UiText namespace="workspace" messageKey="readBook" values={{title: (current.title)}} /></Link>}
      <KnowledgeDocumentPicker
        selectedIds={selectedIds}
        onChange={(next) => setSelectedIds(next ?? [])}
        queryStatus={undefined}
        description={uiI18n.t("bindingDefaultKnowledgeSource", {ns: "knowledge"})}
      />
      <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
        {saveMutation.isPending ? uiI18n.t("savingEllipsis", {ns: "knowledge"}) : uiI18n.t("saveBinding", {ns: "knowledge"})}
      </Button>
    </div>
  );
}
