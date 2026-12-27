import React from 'react';
import { HighlightText } from './HighlightText';
import { splitTextWithLinks } from '../utils/chatLogic';

interface RichMessageTextProps {
  text: string;
  query?: string;
  isMe?: boolean;
  enableMentions?: boolean;
  myHandle?: string;
  onMentionClick?: (handle: string) => void;
}

function renderPlainWithMentions(
  text: string,
  query: string,
  enableMentions: boolean,
  myHandle: string | undefined,
  isMe: boolean,
  keyPrefix: string,
  onMentionClick?: (handle: string) => void
) {
  if (!enableMentions) {
    return <HighlightText key={keyPrefix} text={text} query={query} />;
  }
  const normalizedMy = (myHandle || '').trim().toLowerCase();
  const parts = text.split(/(@[a-zA-Z0-9_.-]{2,32})/g);
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length >= 3) {
      const isMeMention = Boolean(normalizedMy && part.toLowerCase() === normalizedMy);
      const badgeClass = `rounded px-1 font-semibold inline ${
        isMeMention
          ? 'bg-highlight-yellow/25 text-highlight-yellow'
          : isMe
            ? 'bg-white/20 text-white'
            : 'bg-primary/20 text-primary'
      }`;
      if (onMentionClick) {
        return (
          <button
            key={`${keyPrefix}-m-${idx}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMentionClick(part);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className={`${badgeClass} hover:underline underline-offset-2 cursor-pointer`}
          >
            {part}
          </button>
        );
      }
      return (
        <span
          key={`${keyPrefix}-m-${idx}`}
          className={badgeClass}
        >
          {part}
        </span>
      );
    }
    return <HighlightText key={`${keyPrefix}-t-${idx}`} text={part} query={query} />;
  });
}

export const RichMessageText: React.FC<RichMessageTextProps> = ({
  text,
  query = '',
  isMe = false,
  enableMentions = false,
  myHandle,
  onMentionClick,
}) => {
  if (!text) return null;

  const segments = splitTextWithLinks(text);
  const linkClassName = isMe
    ? 'underline underline-offset-2 decoration-white/80 hover:decoration-white font-medium break-all cursor-pointer'
    : 'text-highlight-yellow hover:text-white underline underline-offset-2 decoration-highlight-yellow/70 hover:decoration-white font-medium break-all transition-colors cursor-pointer';

  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.type === 'link') {
          return (
            <a
              key={`link-${idx}`}
              href={seg.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              className={linkClassName}
            >
              <HighlightText text={seg.value} query={query} />
            </a>
          );
        }
        return (
          <React.Fragment key={`seg-${idx}`}>
            {renderPlainWithMentions(
              seg.value,
              query,
              enableMentions,
              myHandle,
              isMe,
              `seg-${idx}`,
              onMentionClick
            )}
          </React.Fragment>
        );
      })}
    </>
  );
};
