import React from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii } from '../theme/tokens';

interface MarkdownMessageProps {
  content: string;
  isUser?: boolean;
}

type Block =
  | { type: 'code'; lang: string; code: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'hr' }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'quote'; text: string }
  | { type: 'bullet'; text: string; indent: number }
  | { type: 'ordered'; index: string; text: string }
  | { type: 'paragraph'; text: string };

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function parseBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r/g, '').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceMatch = line.match(/^```(\w*)/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'code';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Markdown table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Heading
    const hMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (hMatch) {
      blocks.push({ type: 'heading', level: hMatch[1].length, text: hMatch[2].trim() });
      i++;
      continue;
    }

    // Blockquote
    const qMatch = line.match(/^>\s?(.*)$/);
    if (qMatch) {
      const qLines = [qMatch[1]];
      i++;
      while (i < lines.length && lines[i].startsWith('>')) {
        qLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'quote', text: qLines.join('\n') });
      continue;
    }

    // Unordered list item
    const bMatch = line.match(/^(\s*)[-*•]\s+(.*)$/);
    if (bMatch) {
      const indent = Math.min(2, Math.floor((bMatch[1]?.length ?? 0) / 2));
      blocks.push({ type: 'bullet', text: bMatch[2], indent });
      i++;
      continue;
    }

    // Ordered list item
    const oMatch = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (oMatch) {
      blocks.push({ type: 'ordered', index: oMatch[1], text: oMatch[2] });
      i++;
      continue;
    }

    // Paragraph
    const pLines = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].startsWith('```') &&
      !lines[i].match(/^#{1,4}\s+/) &&
      !lines[i].startsWith('>') &&
      !lines[i].match(/^\s*[-*•]\s+/) &&
      !lines[i].match(/^\s*\d+\.\s+/) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      pLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'paragraph', text: pLines.join('\n') });
  }

  return blocks;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|https?:\/\/[^\s)）>]+)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${partIdx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <Text key={key} style={styles.inlineCode}>
          {` ${token.slice(1, -1)} `}
        </Text>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <Text key={key} style={styles.bold}>
          {token.slice(2, -2)}
        </Text>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <Text key={key} style={styles.italic}>
          {token.slice(1, -1)}
        </Text>,
      );
    } else if (token.startsWith('[')) {
      const lm = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (lm) {
        const label = lm[1];
        const url = lm[2];
        const isWeb = /^https?:\/\//i.test(url);
        const isFile = url.startsWith('file://');
        nodes.push(
          <Text
            key={key}
            style={isFile ? styles.fileLink : styles.link}
            onPress={() => {
              if (isWeb) Linking.openURL(url).catch(() => undefined);
            }}
          >
            {isFile ? ` ${label} ` : label}
          </Text>,
        );
      } else {
        nodes.push(token);
      }
    } else if (/^https?:\/\//i.test(token)) {
      nodes.push(
        <Text
          key={key}
          style={styles.link}
          onPress={() => Linking.openURL(token).catch(() => undefined)}
        >
          {token}
        </Text>,
      );
    }

    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }

  return nodes;
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({ content, isUser }) => {
  const { chatFontScale } = useAcp();
  const delta = chatFontScale === 'compact' ? -1.5 : chatFontScale === 'large' ? 2 : 0;
  const blocks = parseBlocks(content || '');
  const baseTextStyle = isUser ? styles.userBodyText : styles.bodyText;
  const textStyle =
    delta === 0
      ? baseTextStyle
      : [baseTextStyle, { fontSize: 13.5 + delta, lineHeight: 20.5 + delta * 1.4 }];
  const codeTextStyle =
    delta === 0
      ? styles.codeBody
      : [styles.codeBody, { fontSize: 11.5 + delta * 0.8, lineHeight: 17 + delta * 1.1 }];

  return (
    <View style={styles.container}>
      {blocks.map((block, idx) => {
        const key = `blk-${idx}`;
        switch (block.type) {
          case 'hr':
            return <View key={key} style={styles.hr} />;
          case 'code':
            return (
              <View key={key} style={styles.codeCard}>
                <View style={styles.codeHeader}>
                  <Text style={styles.codeLang}>{block.lang}</Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <Text style={codeTextStyle} selectable>
                    {block.code}
                  </Text>
                </ScrollView>
              </View>
            );
          case 'table':
            return (
              <ScrollView key={key} horizontal showsHorizontalScrollIndicator={false} style={styles.tableWrap}>
                <View style={styles.tableBox}>
                  <View style={styles.tableHeaderRow}>
                    {block.headers.map((h, hIdx) => (
                      <Text key={`${key}-h-${hIdx}`} style={styles.tableHeaderCell}>
                        {h}
                      </Text>
                    ))}
                  </View>
                  {block.rows.map((row, rIdx) => (
                    <View key={`${key}-r-${rIdx}`} style={styles.tableRow}>
                      {row.map((cell, cIdx) => (
                        <Text key={`${key}-c-${rIdx}-${cIdx}`} style={styles.tableCell}>
                          {renderInline(cell, `${key}-${rIdx}-${cIdx}`)}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            );
          case 'heading':
            return (
              <Text
                key={key}
                selectable
                style={[
                  styles.heading,
                  block.level === 1 && styles.h1,
                  block.level === 2 && styles.h2,
                  block.level >= 3 && styles.h3,
                ]}
              >
                {renderInline(block.text, key)}
              </Text>
            );
          case 'quote':
            return (
              <View key={key} style={styles.quoteBox}>
                <Text style={styles.quoteText} selectable>
                  {renderInline(block.text, key)}
                </Text>
              </View>
            );
          case 'bullet':
            return (
              <View key={key} style={[styles.listRow, { paddingLeft: 2 + block.indent * 14 }]}>
                <Text style={styles.bulletMark}>•</Text>
                <Text style={textStyle} selectable>
                  {renderInline(block.text, key)}
                </Text>
              </View>
            );
          case 'ordered':
            return (
              <View key={key} style={styles.listRow}>
                <Text style={styles.orderMark}>{block.index}.</Text>
                <Text style={textStyle} selectable>
                  {renderInline(block.text, key)}
                </Text>
              </View>
            );
          default:
            return (
              <Text key={key} style={textStyle} selectable>
                {renderInline(block.text, key)}
              </Text>
            );
        }
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 7,
  },
  bodyText: {
    color: '#D8E2F0',
    fontSize: 13.5,
    lineHeight: 21,
    flex: 1,
  },
  userBodyText: {
    color: colors.textPrimary,
    fontSize: 13.5,
    lineHeight: 20,
    flex: 1,
  },
  bold: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  italic: {
    fontStyle: 'italic',
    color: colors.textPrimary,
  },
  inlineCode: {
    fontFamily: monoFont,
    fontSize: 12,
    color: '#7DD3FC',
    backgroundColor: 'rgba(13, 19, 31, 0.9)',
  },
  fileLink: {
    fontFamily: monoFont,
    fontSize: 12,
    color: colors.cyanPill,
    backgroundColor: 'rgba(45, 212, 191, 0.12)',
  },
  link: {
    color: colors.cyanBright,
    textDecorationLine: 'underline',
  },
  hr: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 4,
  },
  heading: {
    color: colors.textPrimary,
    fontWeight: '800',
    marginTop: 6,
  },
  h1: {
    fontSize: 16.5,
    lineHeight: 23,
  },
  h2: {
    fontSize: 15,
    lineHeight: 22,
  },
  h3: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.cyanBright,
  },
  quoteBox: {
    borderLeftWidth: 3,
    borderLeftColor: colors.cyan,
    backgroundColor: 'rgba(45, 212, 191, 0.08)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 4,
  },
  quoteText: {
    color: colors.textSecondary,
    fontSize: 12.5,
    lineHeight: 19,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  bulletMark: {
    color: colors.emeraldGlow,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '800',
  },
  orderMark: {
    color: colors.cyanBright,
    fontSize: 12.5,
    lineHeight: 21,
    fontWeight: '700',
    minWidth: 17,
  },
  codeCard: {
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginVertical: 2,
  },
  codeHeader: {
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  codeLang: {
    color: colors.textMuted,
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  codeBody: {
    color: colors.diffAddText,
    fontFamily: monoFont,
    fontSize: 11.5,
    lineHeight: 17,
    padding: 10,
  },
  tableWrap: {
    marginVertical: 3,
  },
  tableBox: {
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.codeBg,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableHeaderCell: {
    minWidth: 96,
    paddingHorizontal: 10,
    paddingVertical: 6,
    color: colors.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.08)',
  },
  tableCell: {
    minWidth: 96,
    paddingHorizontal: 10,
    paddingVertical: 6,
    color: colors.textSecondary,
    fontSize: 11.5,
  },
});
