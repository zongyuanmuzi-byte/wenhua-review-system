import type React from "react";

interface ArticleInputPanelProps {
  title: string;
  articleType: string;
  text: string;
  canApplyReplacements: boolean;
  isReviewing: boolean;
  isApplyingReplacements: boolean;
  onTitleChange: (value: string) => void;
  onArticleTypeChange: (value: string) => void;
  onTextChange: (value: string) => void;
  onReview: () => void;
  onClear: () => void;
  onFillExample: () => void;
  onApplyReplacements: () => void;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  onScroll?: React.UIEventHandler<HTMLTextAreaElement>;
}

const ARTICLE_TYPES = ["微信公众号文章", "活动新闻稿", "活动通知", "官网新闻", "通用文章"];

export default function ArticleInputPanel({
  title,
  articleType,
  text,
  canApplyReplacements,
  isReviewing,
  isApplyingReplacements,
  onTitleChange,
  onArticleTypeChange,
  onTextChange,
  onReview,
  onClear,
  onFillExample,
  onApplyReplacements,
  inputRef,
  onScroll,
}: ArticleInputPanelProps) {
  const isBusy = isReviewing || isApplyingReplacements;

  return (
    <section className="panel input-panel">
      <div className="panel-header">
        <h2>原文输入</h2>
      </div>

      <div className="field-grid">
        <label>
          <span>文章标题</span>
          <input
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            placeholder="请输入文章标题"
            disabled={isBusy}
          />
        </label>

        <label>
          <span>文章类型</span>
          <select
            value={articleType}
            onChange={(event) => onArticleTypeChange(event.target.value)}
            disabled={isBusy}
          >
            {ARTICLE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="action-row">
        <button type="button" onClick={onFillExample} disabled={isBusy} title="填入示例文本">
          填入示例文本
        </button>
        <button className="primary-button" type="button" onClick={onReview} disabled={isBusy} title="开始审校">
          {isReviewing ? "审校中..." : "开始审校"}
        </button>
        <button
          type="button"
          onClick={onApplyReplacements}
          disabled={!canApplyReplacements || isBusy}
          title="一键修改文章"
        >
          {isApplyingReplacements ? "修改中..." : "一键修改文章"}
        </button>
        <button type="button" onClick={onClear} disabled={isBusy} title="清空输入">
          清空
        </button>
      </div>

      <textarea
        ref={inputRef}
        className="article-textarea"
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        onScroll={onScroll}
        disabled={isBusy}
        placeholder="请在这里粘贴或编辑中文文章..."
      />
    </section>
  );
}
