import { useMemo, useRef, useState } from "react";
import { reviewArticleByApi, rewriteArticleByApi } from "../api/reviewApi";
import ArticleInputPanel from "../components/ArticleInputPanel";
import HighlightedArticle from "../components/HighlightedArticle";
import IssueList from "../components/IssueList";
import RiskSummary from "../components/RiskSummary";
import type { ReviewIssue, ReviewMeta, ReviewResult, ReviewSummary } from "../types/review";
import { reviewArticle } from "../utils/ruleChecker";

interface ReviewPageProps {
  onLogout: () => void;
}

const EMPTY_RESULT: ReviewResult = {
  text: "",
  issues: [],
  summary: { total: 0, high: 0, medium: 0, low: 0 },
};

const EXAMPLE_TEXT =
  "本次活动隆重召开，吸引了约150余名高校高校学生参加。通过本次活动，使大家更加了解中国传统文化，并产生了巨大国际影响。活动包括书法,茶艺,剪纸。如需报名请联系13812345678或发送邮件至test@example.com。本次活动是当地首次举办的最大规模中国文化体验活动。";

function buildSummary(issues: ReviewIssue[]): ReviewSummary {
  return issues.reduce<ReviewSummary>(
    (summary, issue) => ({
      total: summary.total + 1,
      high: summary.high + (issue.severity === "high" ? 1 : 0),
      medium: summary.medium + (issue.severity === "medium" ? 1 : 0),
      low: summary.low + (issue.severity === "low" ? 1 : 0),
    }),
    { total: 0, high: 0, medium: 0, low: 0 },
  );
}

function getModeLabel(meta?: ReviewMeta) {
  if (!meta) return "";
  if (meta.review_mode === "rule_llm") return "规则 + AI 审校";
  if (meta.review_mode === "frontend_fallback") return "本地规则 fallback";
  return "规则审校";
}

export default function ReviewPage({ onLogout }: ReviewPageProps) {
  const [title, setTitle] = useState("");
  const [articleType, setArticleType] = useState("微信公众号文章");
  const [text, setText] = useState("");
  const [reviewResult, setReviewResult] = useState<ReviewResult>(EMPTY_RESULT);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [acceptedIssueIds, setAcceptedIssueIds] = useState<Set<string>>(new Set());
  const [deletedIssueIds, setDeletedIssueIds] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [rewrittenText, setRewrittenText] = useState("");
  const [isReviewing, setIsReviewing] = useState(false);
  const [isApplyingReplacements, setIsApplyingReplacements] = useState(false);
  const [isEditingSource, setIsEditingSource] = useState(true);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const outputRef = useRef<HTMLDivElement | null>(null);

  const visibleIssues = useMemo(
    () => reviewResult.issues.filter((issue) => !deletedIssueIds.has(issue.id)),
    [deletedIssueIds, reviewResult.issues],
  );
  const activeSummary = useMemo(() => buildSummary(visibleIssues), [visibleIssues]);
  const acceptedAutoFixIssues = useMemo(
    () => visibleIssues.filter((issue) => acceptedIssueIds.has(issue.id) && issue.action_type === "auto_fix"),
    [acceptedIssueIds, visibleIssues],
  );
  const modeLabel = getModeLabel(reviewResult.meta);
  const isBusy = isReviewing || isApplyingReplacements;
  const canApplyReplacements = acceptedAutoFixIssues.length > 0 && !isBusy;

  async function runReview(nextText: string, options?: { keepRewrittenText?: boolean }) {
    let result: ReviewResult;

    try {
      result = await reviewArticleByApi({
        title,
        article_type: articleType,
        text: nextText,
      });
    } catch (error) {
      console.warn("Backend review failed, fallback to local rule checker", error);
      const fallbackResult = reviewArticle(nextText);
      result = {
        ...fallbackResult,
        meta: {
          review_mode: "frontend_fallback",
          llm_enabled: false,
          rule_issue_count: fallbackResult.issues.length,
          llm_issue_count: 0,
          fallback_reason: "backend_unavailable",
        },
      };
    }

    setReviewResult(result);
    setAcceptedIssueIds(new Set());
    setDeletedIssueIds(new Set());
    setSelectedIssueId(null);
    setIsEditingSource(false);
    if (!options?.keepRewrittenText) {
      setRewrittenText("");
    }
  }

  async function handleReview() {
    if (isBusy) return;
    setIsReviewing(true);
    setNotice("正在审校，请稍候...");

    try {
      await runReview(text);
      setNotice(null);
    } finally {
      setIsReviewing(false);
    }
  }

  function handleClear() {
    if (isBusy) return;
    setTitle("");
    setText("");
    setReviewResult(EMPTY_RESULT);
    setSelectedIssueId(null);
    setAcceptedIssueIds(new Set());
    setDeletedIssueIds(new Set());
    setRewrittenText("");
    setIsEditingSource(true);
    setNotice(null);
  }

  function handleFillExample() {
    if (isBusy) return;
    setTitle("传统文化体验活动新闻稿");
    setArticleType("活动新闻稿");
    setText(EXAMPLE_TEXT);
    setReviewResult(EMPTY_RESULT);
    setSelectedIssueId(null);
    setAcceptedIssueIds(new Set());
    setDeletedIssueIds(new Set());
    setRewrittenText("");
    setIsEditingSource(true);
    setNotice(null);
  }

  function handleContinueEditing() {
    if (isBusy) return;
    setIsEditingSource(true);
    setReviewResult(EMPTY_RESULT);
    setSelectedIssueId(null);
    setAcceptedIssueIds(new Set());
    setDeletedIssueIds(new Set());
    setRewrittenText("");
    setNotice("已回到原文编辑模式。请重新点击“开始审校”，避免旧标注位置失效。");
  }

  function handleToggleAcceptIssue(issueId: string) {
    const issue = visibleIssues.find((item) => item.id === issueId);
    if (!issue || issue.action_type !== "auto_fix") return;

    setAcceptedIssueIds((previous) => {
      const next = new Set(previous);
      if (next.has(issueId)) {
        next.delete(issueId);
      } else {
        next.add(issueId);
      }
      return next;
    });
  }

  function handleAcceptAllIssues() {
    setAcceptedIssueIds(new Set(visibleIssues.filter((issue) => issue.action_type === "auto_fix").map((issue) => issue.id)));
    setNotice("已将所有可自动修改的问题加入一键修改。需要人工确认的问题不会进入一键修改。");
  }

  function handleDeleteIssue(issueId: string) {
    setDeletedIssueIds((previous) => {
      const next = new Set(previous);
      next.add(issueId);
      return next;
    });
    setAcceptedIssueIds((previous) => {
      const next = new Set(previous);
      next.delete(issueId);
      return next;
    });
    if (selectedIssueId === issueId) {
      setSelectedIssueId(null);
    }
  }

  async function handleApplyReplacements() {
    if (isBusy) return;

    if (acceptedAutoFixIssues.length === 0) {
      setNotice("请先选择可自动修改的问题。需要人工确认的问题不会进入一键修改。");
      return;
    }

    setIsApplyingReplacements(true);
    setNotice("正在把原文和已加入一键修改的问题发送给 AI 修改，请稍候...");

    try {
      const result = await rewriteArticleByApi({
        title,
        article_type: articleType,
        text: reviewResult.text || text,
        accepted_issues: acceptedAutoFixIssues,
      });

      setRewrittenText(result.revised_text);
      setNotice(
        result.llm_used
          ? "已由 AI 根据可自动修改建议返回修改后的文章，请在右侧查看。"
          : "AI 修改不可用，已按可直接替换的建议生成修改后文章，请在右侧查看。",
      );
    } catch (error) {
      console.warn("Backend rewrite failed", error);
      setNotice("一键修改失败：后端暂时没有返回修改后的文章，请检查后端或稍后重试。");
    } finally {
      setIsApplyingReplacements(false);
    }
  }

  async function handleCopyRewrittenText() {
    if (!rewrittenText) return;
    await navigator.clipboard.writeText(rewrittenText);
    setNotice("已复制修改后文章。");
  }

  async function handleReviewRewrittenText() {
    if (!rewrittenText || isBusy) return;

    const nextText = rewrittenText;
    setText(nextText);
    setRewrittenText("");
    setAcceptedIssueIds(new Set());
    setDeletedIssueIds(new Set());
    setSelectedIssueId(null);
    setIsReviewing(true);
    setNotice("正在再次审校修改后文章，请稍候...");

    try {
      await runReview(nextText, { keepRewrittenText: false });
      setNotice(null);
    } finally {
      setIsReviewing(false);
    }
  }

  function handleSelectIssue(issueId: string) {
    setSelectedIssueId(issueId);

    requestAnimationFrame(() => {
      document.getElementById(`highlight-${issueId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById(`card-${issueId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  return (
    <main className="review-page">
      <header className="page-header">
        <div>
          <h1>贝尔格莱德中国文化中心文稿智能审校系统</h1>
          <p>先标注风险，再由人工判断；只有安全的文本问题才进入一键修改。</p>
        </div>
        <button type="button" onClick={onLogout} disabled={isBusy}>
          退出登录
        </button>
      </header>

      {notice ? <div className="global-notice">{notice}</div> : null}

      <div className="review-layout">
        <aside className="panel suggestions-panel">
          <div className="panel-header">
            <h2>问题与建议</h2>
          </div>
          <RiskSummary summary={activeSummary} />
          {reviewResult.meta ? (
            <div className="review-meta">
              <div>当前模式：{modeLabel}</div>
              <div>规则问题：{reviewResult.meta.rule_issue_count}</div>
              <div>AI 问题：{reviewResult.meta.llm_issue_count}</div>
              {reviewResult.meta.llm_model ? <div>模型：{reviewResult.meta.llm_model}</div> : null}
              {reviewResult.meta.fallback_reason ? <div>降级原因：{reviewResult.meta.fallback_reason}</div> : null}
              <div>已加入一键修改：{acceptedAutoFixIssues.length}</div>
            </div>
          ) : null}
          <IssueList
            issues={visibleIssues}
            selectedIssueId={selectedIssueId}
            acceptedIssueIds={acceptedIssueIds}
            isBusy={isBusy}
            onSelectIssue={handleSelectIssue}
            onToggleAcceptIssue={handleToggleAcceptIssue}
            onAcceptAllIssues={handleAcceptAllIssues}
            onDeleteIssue={handleDeleteIssue}
          />
        </aside>

        <section className="source-column">
          {isEditingSource ? (
            <ArticleInputPanel
              title={title}
              articleType={articleType}
              text={text}
              canApplyReplacements={canApplyReplacements}
              isReviewing={isReviewing}
              isApplyingReplacements={isApplyingReplacements}
              onTitleChange={setTitle}
              onArticleTypeChange={setArticleType}
              onTextChange={setText}
              onReview={handleReview}
              onClear={handleClear}
              onFillExample={handleFillExample}
              onApplyReplacements={handleApplyReplacements}
              inputRef={inputRef}
            />
          ) : (
            <section className="panel review-panel">
              <div className="panel-header panel-header-row">
                <h2>审校标注</h2>
                <div className="panel-header-actions">
                  {modeLabel ? <span className="review-mode-label">{modeLabel}</span> : null}
                  <button type="button" onClick={handleContinueEditing} disabled={isBusy}>
                    继续编辑原文
                  </button>
                  <button type="button" onClick={handleApplyReplacements} disabled={!canApplyReplacements}>
                    {isApplyingReplacements ? "修改中..." : "一键修改文章"}
                  </button>
                </div>
              </div>
              <HighlightedArticle
                text={reviewResult.text}
                issues={visibleIssues}
                selectedIssueId={selectedIssueId}
                acceptedIssueIds={acceptedIssueIds}
                onSelectIssue={handleSelectIssue}
                containerRef={outputRef}
              />
            </section>
          )}
        </section>

        <section className="panel rewritten-panel">
          <div className="panel-header panel-header-row">
            <h2>修改后文章</h2>
            <div className="panel-header-actions">
              <button type="button" onClick={handleCopyRewrittenText} disabled={!rewrittenText || isBusy}>
                复制修改后文章
              </button>
              <button type="button" onClick={handleReviewRewrittenText} disabled={!rewrittenText || isBusy}>
                再次审校修改后文章
              </button>
            </div>
          </div>
          <div className="rewritten-article">
            {rewrittenText || (
              <p className="empty-text">请先在左侧选择可自动修改的问题，然后点击“一键修改文章”。</p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
