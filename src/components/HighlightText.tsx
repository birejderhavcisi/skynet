import React from 'react';

interface HighlightTextProps {
  text: string;
  query: string;
  className?: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const HighlightText: React.FC<HighlightTextProps> = ({ text, query, className }) => {
  const trimmed = query.trim();
  if (!trimmed) {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }

  const regex = new RegExp(`(${escapeRegExp(trimmed)})`, 'gi');
  const parts = text.split(regex);
  const lowerQuery = trimmed.toLocaleLowerCase('tr-TR');

  return (
    <span className={className}>
      {parts.map((part, index) => {
        if (part.toLocaleLowerCase('tr-TR') === lowerQuery) {
          return (
            <mark
              key={`${part}-${index}`}
              className="rounded bg-highlight-yellow/25 px-0.5 text-highlight-yellow"
            >
              {part}
            </mark>
          );
        }
        return <React.Fragment key={`${part}-${index}`}>{part}</React.Fragment>;
      })}
    </span>
  );
};
