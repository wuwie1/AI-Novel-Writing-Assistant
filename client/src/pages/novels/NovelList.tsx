import { i18n as uiI18n, useTranslation as useUiTranslation, toUiText as uiTextValue } from "@/i18n";
import type { NovelExportFormat } from "@ai-novel/shared/types/novelExport";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { DirectorContinuationMode } from "@ai-novel/shared/types/novelDirector";
import type {
  DirectorBookAutomationAction,
  DirectorBookAutomationProjection,
} from "@ai-novel/shared/types/directorRuntime";
import { useNavigate } from "react-router-dom";
import { useRouteFields } from "@/platform";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getDirectorBookAutomationProjection } from "@/api/novelDirector";
import { continueNovelWorkflow } from "@/api/novelWorkflow";
import { deleteNovel, downloadNovelExport, downloadNovelSavedDraft, getNovelDetail, getNovelList, type NovelListItem } from "@/api/novel";
import { queryKeys } from "@/api/queryKeys";
import AICockpit from "@/components/autoDirector/AICockpit";
import FirstNovelJourneyStrip from "@/components/onboarding/FirstNovelJourneyStrip";
import { useDemoSession } from "@/components/layout/demo/DemoRuntime";
import { Button } from "@/components/ui/button";
import {
  AppDialogContent,
  Dialog,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { resolveWorkflowContinuationFeedback } from "@/lib/novelWorkflowContinuation";
import { getDirectorCockpitActionHref, getNovelWorkspaceHref } from "@/lib/novelRoutes";
import {
  getDirectorCockpitContinuationMode,
  isDirectorCockpitContinuationAction,
} from "@/lib/directorCockpitActions";
import { useTaskRecovery } from "@/components/layout/TaskRecoveryContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NovelListEmptyState } from "./components/list/NovelListEmptyState";
import { NovelListFilterBar } from "./components/list/NovelListFilterBar";
import { NovelListHeader } from "./components/list/NovelListHeader";
import { NovelListPagination } from "./components/list/NovelListPagination";
import { NovelListSkeleton } from "./components/list/NovelListSkeleton";
import { NovelProjectCard } from "./components/list/NovelProjectCard";
import { NovelContinueCard, NovelShelfCard } from "./components/list/NovelShelfCard";
import { NovelCoverDialog } from "./components/cover/NovelCoverDialog";
import { createDefaultNovelBasicFormState, type NovelBasicFormState } from "./novelBasicInfo.shared";
import {
  buildNovelListSummary,
  getNovelWorkflowTask,
  isNovelInContinueSection,
  NOVEL_LIST_PAGE_SIZE,
  type StatusFilter,
  type WritingModeFilter,
} from "./components/list/novelListViewModel";

function createDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export interface NovelListPresentation {
  novels: NovelListItem[];
  selectedNovel: NovelListItem | null;
  selectionPending: boolean;
  retrySelection: () => void;
  clearFilters: () => void;
  total: number;
  page: number;
  totalPages: number;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  search: string;
  setSearch: (value: string) => void;
  status: StatusFilter;
  setStatus: (value: StatusFilter) => void;
  writingMode: WritingModeFilter;
  setWritingMode: (value: WritingModeFilter) => void;
  narrativeForm: "all" | "short_story" | "long_novel";
  setNarrativeForm: (value: "all" | "short_story" | "long_novel") => void;
  sort: "updated" | "created" | "progress";
  setSort: (value: "updated" | "created" | "progress") => void;
  view: "shelf" | "workbench";
  setView: (value: "shelf" | "workbench") => void;
  setPage: (page: number) => void;
  refetch: () => void;
  openNovel: (id: string) => void;
  openCockpit: (id: string) => void;
  openCover: (id: string) => void;
  download: (input: { novelId: string; novelTitle: string }) => void;
  remove: (id: string, title: string, options?: { confirmed?: boolean }) => void;
  downloadPendingId: string | null;
  deletePendingId: string | null;
}

export default function NovelList({ render }: { render?: (model: NovelListPresentation) => ReactNode } = {}) {
  useUiTranslation("novelList");
  const navigate = useNavigate();
  const demo = useDemoSession();
  const [searchParams, update] = useRouteFields();
  const queryClient = useQueryClient();
  const [exportNovel, setExportNovel] = useState<{ novelId: string; novelTitle: string } | null>(null);
  const storedView = typeof window !== "undefined" ? window.localStorage.getItem("novel-list-view") : null;
  const initialView = searchParams.get("view") === "workbench" || searchParams.get("view") === "shelf"
    ? searchParams.get("view") as "shelf" | "workbench"
    : storedView === "workbench" ? "workbench" : "shelf";
  const initialStatus = (["all", "draft", "published"].includes(searchParams.get("status") ?? "")
    ? searchParams.get("status")
    : "all") as StatusFilter;
  const initialWritingMode = (["all", "original", "continuation"].includes(searchParams.get("writingMode") ?? "")
    ? searchParams.get("writingMode")
    : "all") as WritingModeFilter;
  const initialNarrativeForm = (["all", "short_story", "long_novel"].includes(searchParams.get("narrativeForm") ?? "")
    ? searchParams.get("narrativeForm")
    : "all") as "all" | "short_story" | "long_novel";
  const initialSort = (["updated", "created", "progress"].includes(searchParams.get("sort") ?? "")
    ? searchParams.get("sort")
    : "updated") as "updated" | "created" | "progress";
  const initialSearch = searchParams.get("q")?.trim() ?? "";
  const view = initialView;
  const status = initialStatus;
  const writingMode = initialWritingMode;
  const narrativeForm = initialNarrativeForm;
  const sort = initialSort;
  const search = initialSearch;
  const rawPage = Number(searchParams.get("page"));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const filter = (key: string, value: string, fallback = "all") => update({ [key]: value === fallback ? null : value, page: null }, true);
  const setStatus = (value: StatusFilter) => filter("status", value);
  const setWritingMode = (value: WritingModeFilter) => filter("writingMode", value);
  const setNarrativeForm = (value: NovelListPresentation["narrativeForm"]) => filter("narrativeForm", value);
  const setSort = (value: NovelListPresentation["sort"]) => filter("sort", value, "updated");
  const setPage = (value: number) => update({ page: value > 1 ? String(value) : null });
  const [draft, setDraft] = useState<{ origin: URLSearchParams; text: string } | null>(null);
  const searchInput = draft?.origin === searchParams ? draft.text : search;
  const setSearchInput = (text: string) => setDraft({ origin: searchParams, text });
  useEffect(() => {
    if (draft?.origin !== searchParams) return;
    const timer = window.setTimeout(() => update({ q: draft.text.trim(), page: null }, true), 250);
    return () => window.clearTimeout(timer);
  }, [draft, searchParams, update]);
  const [cockpitNovelId, setCockpitNovelId] = useState<string | null>(null);
  const [coverNovelId, setCoverNovelId] = useState<string | null>(null);
  const { candidateCount: recoveryCandidateCount, openDialog: openRecoveryDialog } = useTaskRecovery();
  const effectiveSearch = render || view === "shelf" ? search : "";
  const effectiveNarrativeForm = render || view === "shelf" ? narrativeForm : "all";
  const effectiveSort = render || view === "shelf" ? sort : "updated";

  const novelListQuery = useQuery({
    queryKey: [...queryKeys.novels.list(page, NOVEL_LIST_PAGE_SIZE), view, effectiveSearch, status, writingMode, effectiveNarrativeForm, effectiveSort],
    queryFn: () => getNovelList({
      page,
      limit: NOVEL_LIST_PAGE_SIZE,
      search: effectiveSearch,
      status,
      writingMode,
      narrativeForm: effectiveNarrativeForm,
      sort: effectiveSort,
    }),
    staleTime: 30_000,
    refetchInterval: (query) => {
      const items = query.state.data?.data?.items ?? [];
      return items.some((novel) => {
        const task = novel.narrativeForm === "short_story"
          ? novel.latestCreationStudioTask
          : novel.latestAutoDirectorTask;
        return task?.status === "queued" || task?.status === "running" || task?.status === "waiting_approval";
      })
        ? 4000
        : false;
    },
  });

  const cockpitProjectionQuery = useQuery({
    queryKey: cockpitNovelId
      ? queryKeys.novels.directorBookAutomation(cockpitNovelId)
      : ["novels", "director-book-automation", "idle"],
    queryFn: () => getDirectorBookAutomationProjection(cockpitNovelId ?? ""),
    enabled: Boolean(cockpitNovelId),
    staleTime: 10_000,
    refetchInterval: (query) => {
      return query.state.data?.data?.projection.displayState === "processing" ? 4000 : false;
    },
  });

  const deleteNovelMutation = useMutation({
    mutationFn: (id: string) => deleteNovel(id),
    onSuccess: async () => {
      await Promise.all([
        queryKeys.novels.all,
        ["tasks"],
        ["director-next", "runs"],
        ["legacyDirectorHistory"],
        ["auto-director-follow-ups"],
        ["agent-runs"],
      ].map(queryKey => queryClient.invalidateQueries({ queryKey })));
      toast.success(uiI18n.t("presentation.novelDeleted", {ns: "novelList"}));
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : uiI18n.t("presentation.couldNotDeleteTheNovel", {ns: "novelList"}));
    },
  });

  const downloadNovelMutation = useMutation({
    mutationFn: (input: { novelId: string; novelTitle: string; format: NovelExportFormat }) => downloadNovelExport(
      input.novelId,
      input.format,
      "full",
      input.novelTitle,
    ),
    onSuccess: ({ blob, fileName }) => {
      createDownload(blob, fileName);
      toast.success(uiI18n.t("presentation.exportStarted", {ns: "novelList"}));
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : uiI18n.t("presentation.couldNotExportTheNovel", {ns: "novelList"}));
    },
  });

  const downloadDraftMutation = useMutation({
    mutationFn: (input: { novelId: string; novelTitle: string }) => downloadNovelSavedDraft(input.novelId, input.novelTitle),
    onSuccess: ({ blob, fileName }) => {
      createDownload(blob, fileName);
      toast.success(uiI18n.t("draftDownloadStarted", {ns: "novelList"}));
    },
    onError: (error) => toast.error(error.message || uiI18n.t("draftDownloadFailed", {ns: "novelList"})),
  });

  const continueWorkflowMutation = useMutation({
    mutationFn: async (input: {
      taskId: string;
      mode?: DirectorContinuationMode;
    }) => continueNovelWorkflow(input.taskId, input.mode ? { continuationMode: input.mode } : undefined),
    onSuccess: async (response, input) => {
      const invalidations = [
        queryClient.invalidateQueries({ queryKey: queryKeys.novels.all }),
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
      ];
      if (cockpitNovelId) {
        invalidations.push(
          queryClient.invalidateQueries({ queryKey: queryKeys.novels.directorBookAutomation(cockpitNovelId) }),
        );
      }
      await Promise.all(invalidations);
      const feedback = resolveWorkflowContinuationFeedback(response.data, {
        mode: input.mode,
      });
      if (feedback.tone === "error") {
        toast.error(feedback.message);
        return;
      }
      toast.success(feedback.message);
    },
    onError: (error, input) => {
      toast.error(
        error instanceof Error
          ? error.message
          : input.mode === "auto_execute_range"
            ? uiI18n.t("presentation.couldNotContinueAutomaticExecutionOfTheCurrentChapter", {ns: "novelList"})
            : uiI18n.t("presentation.couldNotContinueAutoDirector", {ns: "novelList"}),
      );
    },
  });

  const allNovels = novelListQuery.data?.data?.items ?? [];
  const totalPages = novelListQuery.data?.data?.totalPages ?? 1;
  const totalNovels = novelListQuery.data?.data?.total ?? 0;
  const selectedId = render ? searchParams.get("selectedNovelId") : null;
  const listed = allNovels.find((item) => item.id === selectedId);
  const metadata = useQuery({
    queryKey: queryKeys.novels.detail(selectedId ?? ""),
    queryFn: () => getNovelDetail(selectedId!), enabled: !!selectedId && !listed && !novelListQuery.isPending, retry: false,
  });
  const book = metadata.data?.data;
  const selectedNovel: NovelListItem | null = listed ?? (book && book.id === selectedId ? {
    ...book, _count: { chapters: book.chapters.length, characters: book.characters.length },
  } : null);
  const findBook = (id: string | null) => allNovels.find(item => item.id === id) ?? (selectedNovel?.id === id ? selectedNovel : null);
  const selectedCockpitNovel = findBook(cockpitNovelId);
  const cockpitProjection = cockpitProjectionQuery.data?.data?.projection ?? null;

  const currentLocale = uiI18n.resolvedLanguage === "en" ? "en" : "zh-CN";
  const novels = useMemo(() => {
    if (!demo) return allNovels;
    const preferredSampleId = currentLocale === "en" ? "demo-sample-novel-en" : "demo-sample-novel-zh";
    const rank = (id: string) => {
      if (!id.startsWith("demo-sample-novel-")) return 0;
      return id === preferredSampleId ? 1 : 2;
    };
    return allNovels.slice().sort((left, right) => rank(left.id) - rank(right.id));
  }, [allNovels, currentLocale, demo]);
  const summary = useMemo(() => buildNovelListSummary(allNovels), [allNovels]);

  useEffect(() => {
    if (novelListQuery.isSuccess && page > Math.max(1, totalPages)) {
      update({ page: totalPages > 1 ? String(totalPages) : null }, true);
    }
  }, [page, totalPages, novelListQuery.isSuccess, update]);

  const handleDelete = (novelId: string, title: string, options?: { confirmed?: boolean }) => {
    if (!options?.confirmed) {
      const confirmed = window.confirm(uiI18n.t("presentation.deleteNovelConfirmation", {ns:"novelList",title}));
      if (!confirmed) {
        return;
      }
    }
    deleteNovelMutation.mutate(novelId);
  };

  const openNovelEditor = (novelId: string) => {
    const novel = findBook(novelId);
    if (novel) navigate(getNovelWorkspaceHref(novel));
  };

  const handleViewChange = (nextView: "shelf" | "workbench") => {
    window.localStorage.setItem("novel-list-view", nextView);
    update({ view: nextView, page: null }, true);
  };
  const coverNovel = findBook(coverNovelId);
  const continueNovels = useMemo(
    () => novels.filter(isNovelInContinueSection).slice(0, 3),
    [novels],
  );
  const coverBasicForm = useMemo<NovelBasicFormState | null>(() => {
    if (!coverNovel) return null;
    const base = createDefaultNovelBasicFormState(coverNovel.writingLanguage);
    return {
      ...base,
      title: coverNovel.title,
      penName: coverNovel.penName ?? "",
      description: coverNovel.description ?? "",
      targetAudience: coverNovel.targetAudience ?? "",
      bookSellingPoint: coverNovel.bookSellingPoint ?? "",
      competingFeel: coverNovel.competingFeel ?? "",
      first30ChapterPromise: coverNovel.first30ChapterPromise ?? "",
      status: coverNovel.status,
      writingMode: coverNovel.writingMode,
      projectMode: coverNovel.projectMode ?? base.projectMode,
      writingPlatformPreference: coverNovel.writingPlatform ?? base.writingPlatformPreference,
      narrativePov: coverNovel.narrativePov ?? base.narrativePov,
      pacePreference: coverNovel.pacePreference ?? base.pacePreference,
      styleTone: coverNovel.styleTone ?? "",
      emotionIntensity: coverNovel.emotionIntensity ?? base.emotionIntensity,
      aiFreedom: coverNovel.aiFreedom ?? base.aiFreedom,
      postGenerationStyleReviewEnabled: coverNovel.postGenerationStyleReviewEnabled,
      defaultChapterLength: coverNovel.defaultChapterLength ?? base.defaultChapterLength,
      estimatedChapterCount: coverNovel.estimatedChapterCount ?? base.estimatedChapterCount,
      projectStatus: coverNovel.projectStatus ?? base.projectStatus,
      storylineStatus: coverNovel.storylineStatus ?? base.storylineStatus,
      outlineStatus: coverNovel.outlineStatus ?? base.outlineStatus,
      resourceReadyScore: coverNovel.resourceReadyScore ?? base.resourceReadyScore,
    };
  }, [coverNovel]);

  const handleCockpitAction = (
    projection: DirectorBookAutomationProjection,
    action: DirectorBookAutomationAction,
  ) => {
    const taskId = action.commandPayload?.taskId ?? action.target.taskId ?? projection.latestTask?.id;
    if (taskId && isDirectorCockpitContinuationAction(action)) {
      continueWorkflowMutation.mutate({
        taskId,
        mode: getDirectorCockpitContinuationMode(action),
      });
      return;
    }
    setCockpitNovelId(null);
    navigate(getDirectorCockpitActionHref(projection, action));
  };

  return (
    <div className={render ? "mac-novel-feature" : "space-y-5"}>
      {render ? render({
        novels, selectedNovel, selectionPending: novelListQuery.isPending || metadata.isFetching,
        retrySelection: () => { void metadata.refetch(); },
        clearFilters: () => { setDraft(null); update({ status: null, q: null, writingMode: null, narrativeForm: null, sort: null, page: null }, true); },
        total: totalNovels, page, totalPages,
        isPending: novelListQuery.isPending, isError: novelListQuery.isError, isFetching: novelListQuery.isFetching,
        search: searchInput, setSearch: setSearchInput, status, setStatus,
        writingMode, setWritingMode, narrativeForm, setNarrativeForm, sort, setSort,
        view, setView: handleViewChange,
        setPage, refetch: () => { void novelListQuery.refetch(); }, openNovel: openNovelEditor,
        openCockpit: setCockpitNovelId, openCover: setCoverNovelId,
        download: setExportNovel, remove: handleDelete,
        downloadPendingId: downloadNovelMutation.isPending ? downloadNovelMutation.variables?.novelId ?? null : null,
        deletePendingId: deleteNovelMutation.isPending ? deleteNovelMutation.variables ?? null : null,
      }) : <>
      <NovelListHeader
        page={page}
        totalPages={totalPages}
        totalNovels={totalNovels}
        recoveryCandidateCount={recoveryCandidateCount}
        summary={summary}
        onOpenRecovery={openRecoveryDialog}
        view={view}
        onViewChange={handleViewChange}
      />

      <FirstNovelJourneyStrip />
      <NovelListFilterBar
        status={status}
        writingMode={writingMode}
        onStatusChange={setStatus}
        onWritingModeChange={setWritingMode}
        view={view}
        onViewChange={handleViewChange}
        totalNovels={totalNovels}
        recoveryCandidateCount={recoveryCandidateCount}
        onOpenRecovery={openRecoveryDialog}
        search={searchInput}
        onSearchChange={setSearchInput}
        narrativeForm={narrativeForm}
        onNarrativeFormChange={setNarrativeForm}
        sort={sort}
        onSortChange={setSort}
      />

      {novelListQuery.isPending ? (
        <NovelListSkeleton view={view} />
      ) : novelListQuery.isError ? (
        <Card>
          <CardHeader>
            <CardTitle>{uiI18n.t("couldNotLoadTheNovelList", {ns: "novelList"})}</CardTitle>
            <CardDescription>{uiI18n.t("couldNotLoadTheProjectListPleaseTryAgain", {ns: "novelList"})}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => void novelListQuery.refetch()}>{uiI18n.t("reload", {ns: "novelList"})}</Button>
          </CardContent>
        </Card>
      ) : novels.length === 0 ? (
        <NovelListEmptyState
          filtered={Boolean(effectiveSearch) || status !== "all" || writingMode !== "all" || effectiveNarrativeForm !== "all"}
          onClearFilters={() => {
            setDraft(null);
            update({ q: null, status: null, writingMode: null, narrativeForm: null, page: null });
          }}
        />
      ) : (
        <>
          {view === "shelf" ? (
            <div className="space-y-6">
              {continueNovels.length > 0 ? (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold tracking-tight">{uiI18n.t("continueWriting", { ns: "novelList" })}</h2>
                  </div>
                  <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                    {continueNovels.map((novel) => (
                      <NovelContinueCard key={`continue-${novel.id}`} novel={novel} onManageCover={demo ? undefined : setCoverNovelId} onDownload={setExportNovel} onDelete={handleDelete} />
                    ))}
                  </div>
                </section>
              ) : null}
              <section className="space-y-3">
                <h2 className="text-base font-semibold tracking-tight">{uiI18n.t("myWorks", { ns: "novelList" })}</h2>
                <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(192px,1fr))] gap-5">
                  {novels.filter((novel) => !continueNovels.some((item) => item.id === novel.id)).map((novel) => (
                    <NovelShelfCard key={novel.id} novel={novel} onManageCover={demo ? undefined : setCoverNovelId} onDownload={setExportNovel} onDelete={handleDelete} />
                  ))}
                </div>
              </section>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {novels.map((novel) => (
                <NovelProjectCard
                  key={novel.id}
                  novel={novel}
                  continuePendingTaskId={continueWorkflowMutation.isPending
                    ? continueWorkflowMutation.variables?.taskId ?? null
                    : null}
                  downloadPendingNovelId={downloadNovelMutation.isPending
                    ? downloadNovelMutation.variables?.novelId ?? null
                    : null}
                  deletePendingNovelId={deleteNovelMutation.isPending ? deleteNovelMutation.variables ?? null : null}
                  onOpenNovel={openNovelEditor}
                  onOpenCockpit={setCockpitNovelId}
                  onContinueWorkflow={continueWorkflowMutation.mutate}
                  onDownload={setExportNovel}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
          <NovelListPagination
            page={page}
            totalPages={totalPages}
            isFetching={novelListQuery.isFetching}
            onPageChange={setPage}
          />
        </>
      )}

      </>}

      <Dialog open={Boolean(exportNovel)} onOpenChange={(open) => { if (!open) setExportNovel(null); }}>
        <AppDialogContent title={uiI18n.t("exportWork", {ns: "novelList"})} description={uiI18n.t("chooseADownloadFormatFor", {ns: "novelList", value1: uiTextValue((exportNovel?.novelTitle ?? ""), "template")})} className="max-w-md">
          <div className="mb-4 space-y-2 border-b pb-4">
            <Button disabled={downloadDraftMutation.isPending} onClick={() => { if (exportNovel) downloadDraftMutation.mutate(exportNovel); }}>
              {downloadDraftMutation.isPending ? uiI18n.t("preparingSavedDraft", {ns: "novelList"}) : uiI18n.t("downloadSavedDraft", {ns: "novelList"})}
            </Button>
            <p className="text-sm leading-6 text-muted-foreground">{uiI18n.t("savedDraftNoAi", {ns: "novelList"})}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {([ ["txt", uiI18n.t("presentation.txtManuscript", {ns: "novelList"})], ["zip", uiI18n.t("presentation.zipByChapter", {ns: "novelList"})], ["markdown", "Markdown"], ["json", "JSON"] ] as const).map(([format, label]) => (
              <Button key={format} variant="outline" disabled={downloadNovelMutation.isPending}
                onClick={() => { if (exportNovel) downloadNovelMutation.mutate({ ...exportNovel, format }); }}>
                {downloadNovelMutation.isPending && downloadNovelMutation.variables.format === format ? uiI18n.t("exporting2", {ns: "novelList"}) : label}
              </Button>
            ))}
          </div>
        </AppDialogContent>
      </Dialog>

      {coverNovel && coverBasicForm ? (
        <NovelCoverDialog
          open={Boolean(coverNovelId)}
          novelId={coverNovel.id}
          basicForm={coverBasicForm}
          genreOptions={[]}
          storyModeOptions={[]}
          worldOptions={[]}
          onOpenChange={(open) => {
            if (!open) {
              setCoverNovelId(null);
              void queryClient.invalidateQueries({ queryKey: queryKeys.novels.all });
            }
          }}
        />
      ) : null}

      <Dialog
        open={Boolean(cockpitNovelId)}
        onOpenChange={(open) => {
          if (!open) {
            setCockpitNovelId(null);
          }
        }}
      >
        <AppDialogContent
          className="max-w-2xl"
          title={uiI18n.t("aiCockpit", {ns: "novelList"})}
          description={
            selectedCockpitNovel?.title
              ? uiI18n.t("viewAiProgressAndNextStepsFor", {ns: "novelList", title: uiTextValue((selectedCockpitNovel.title), "template")})
              : uiI18n.t("viewAiProgressAndNextStepsForThisNovel", {ns: "novelList"})
          }
        >
          {cockpitProjectionQuery.isPending ? (
            <div className="rounded-lg border p-3 text-sm text-muted-foreground">{uiI18n.t("loadingAiStatusForThisNovel", {ns: "novelList"})}</div>
          ) : cockpitProjectionQuery.isError ? (
            <div className="rounded-lg border p-3">
              <div className="text-sm text-muted-foreground">{uiI18n.t("couldNotLoadAiStatusForThisNovelPlease", {ns: "novelList"})}</div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={() => void cockpitProjectionQuery.refetch()}
              >{uiI18n.t("reload2", {ns: "novelList"})}</Button>
            </div>
          ) : cockpitProjection ? (
            <AICockpit
              projection={cockpitProjection}
              mode="focusedNovel"
              isActionPending={continueWorkflowMutation.isPending}
              onAction={handleCockpitAction}
              onOpenNovel={(projection) => {
                setCockpitNovelId(null);
                navigate(projection.focusNovel.href);
              }}
            />
          ) : (
            <AICockpit fallbackSummary={uiI18n.t("presentation.thisNovelHasNoAiExecutionTaskNeedingAttention", {ns: "novelList"})} />
          )}
        </AppDialogContent>
      </Dialog>
    </div>
  );
}
