import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORY_TTL_MS,
  applyPollVote,
  buildLocationMapUrl,
  classifyCallQuality,
  computeDmReadStatus,
  computeTimedMuteUntilMs,
  doesTextMentionHandle,
  filterMissedCalls,
  formatDisappearingLabel,
  formatMuteUntilLabel,
  generateInviteCode,
  getMentionQueryAtCursor,
  getMessageDateLabel,
  getMyReactionsFromMap,
  isMessageExpired,
  isPeerBlocked,
  isQuietHoursActive,
  isStoryActive,
  isTimedMuteActive,
  mergePinnedMessages,
  normalizeDesiredHandle,
  normalizeInterestTags,
  normalizeProfileUrl,
  removePinnedMessage,
  splitTextWithLinks,
  toggleUserReaction,
  validateRoomJoinCode,
} from './chatLogic';
import {
  formatChatAsJson,
  formatChatAsTxt,
  sanitizeExportFilename,
} from './exportChat';
import {
  extractFirstLinkPreview,
  getFirstUnseenStoryIndex,
  getRoomMessageReaders,
  hasUnseenStoryItems,
  isStoryItemSeen,
} from './chatLogic';

test('applyPollVote records vote, switches vote, and toggles off cleanly', () => {
  const initial = [
    { label: 'Evet', votes: 0 },
    { label: 'Hayır', votes: 0 },
  ];

  const v1 = applyPollVote(initial, undefined, 'u1', 0);
  assert.equal(v1.pollOptions[0].votes, 1);
  assert.equal(v1.pollOptions[1].votes, 0);
  assert.equal(v1.pollSelectedIndex, 0);
  assert.equal(v1.pollVotes.u1, 0);

  // Switch vote to option 1
  const v2 = applyPollVote(v1.pollOptions, v1.pollVotes, 'u1', 1);
  assert.equal(v2.pollOptions[0].votes, 0);
  assert.equal(v2.pollOptions[1].votes, 1);
  assert.equal(v2.pollSelectedIndex, 1);

  // Second user votes option 1
  const v3 = applyPollVote(v2.pollOptions, v2.pollVotes, 'u2', 1);
  assert.equal(v3.pollOptions[1].votes, 2);

  // Toggle off u1 vote
  const v4 = applyPollVote(v3.pollOptions, v3.pollVotes, 'u1', 1);
  assert.equal(v4.pollOptions[1].votes, 1);
  assert.equal(v4.pollSelectedIndex, undefined);
  assert.equal('u1' in v4.pollVotes, false);
});

test('toggleUserReaction persists per-user emoji toggles without double counting', () => {
  const r1 = toggleUserReaction(undefined, 'alice', '❤️');
  assert.equal(r1.reactions['❤️'], 1);
  assert.deepEqual(r1.myReactions, ['❤️']);

  const r2 = toggleUserReaction(r1.reactionUsers, 'bob', '❤️');
  assert.equal(r2.reactions['❤️'], 2);
  assert.deepEqual(getMyReactionsFromMap(r2.reactionUsers, 'alice'), ['❤️']);

  // Alice taps ❤️ again -> removed cleanly
  const r3 = toggleUserReaction(r2.reactionUsers, 'alice', '❤️');
  assert.equal(r3.reactions['❤️'], 1);
  assert.deepEqual(r3.myReactions, []);
  assert.deepEqual(getMyReactionsFromMap(r3.reactionUsers, 'bob'), ['❤️']);
});

test('isStoryActive enforces 24 hour expiry window', () => {
  const now = 1_700_000_000_000;
  assert.equal(isStoryActive(now - 60_000, now), true);
  assert.equal(isStoryActive(now - STORY_TTL_MS, now), true);
  assert.equal(isStoryActive(now - STORY_TTL_MS - 1, now), false);
});

test('isPeerBlocked matches by UID or @handle case-insensitively', () => {
  assert.equal(isPeerBlocked(['uid_123', '@KötüÜye'], 'uid_123', '@diger'), true);
  assert.equal(isPeerBlocked(['uid_123', '@KötüÜye'], 'uid_999', '@kötüüye · çevrimiçi'), true);
  assert.equal(isPeerBlocked(['uid_123'], 'uid_999', '@temiz'), false);
});

test('generateInviteCode and validateRoomJoinCode enforce private codes', () => {
  const code = generateInviteCode(0.42);
  assert.equal(code.length, 6);
  assert.equal(validateRoomJoinCode('private', code, '#gizli', code.toLowerCase()), true);
  assert.equal(validateRoomJoinCode('private', code, '#gizli', '#gizli'), false);
  assert.equal(validateRoomJoinCode('public', undefined, '#genel', '#genel'), true);
});

test('buildLocationMapUrl extracts coordinates or builds search url', () => {
  const coordUrl = buildLocationMapUrl('Konumum', '41.0082, 28.9784');
  assert.match(coordUrl, /mlat=41\.0082/);
  assert.match(coordUrl, /mlon=28\.9784/);

  const searchUrl = buildLocationMapUrl('Kadıköy Moda', 'İstanbul');
  assert.match(searchUrl, /search\?query=Kad/);
});

test('computeDmReadStatus returns read only when peer lastReadAt covers lastMessageAt', () => {
  assert.equal(
    computeDmReadStatus({
      myUid: 'me',
      peerUid: 'peer',
      lastSenderId: 'me',
      lastMessageAtMs: 1000,
      peerLastReadMs: 1200,
      readReceiptsEnabled: true,
    }),
    'read'
  );
  assert.equal(
    computeDmReadStatus({
      myUid: 'me',
      peerUid: 'peer',
      lastSenderId: 'me',
      lastMessageAtMs: 1500,
      peerLastReadMs: 1200,
      readReceiptsEnabled: true,
    }),
    'sent'
  );
  assert.equal(
    computeDmReadStatus({
      myUid: 'me',
      peerUid: 'peer',
      lastSenderId: 'me',
      lastMessageAtMs: 1000,
      peerLastReadMs: 2000,
      readReceiptsEnabled: false,
    }),
    'sent'
  );
});

test('isMessageExpired filters only messages whose expiry has passed', () => {
  const now = 1_700_000_000_000;
  assert.equal(isMessageExpired(undefined, now), false);
  assert.equal(isMessageExpired(0, now), false);
  assert.equal(isMessageExpired(now + 1000, now), false);
  assert.equal(isMessageExpired(now, now), true);
  assert.equal(isMessageExpired(now - 5000, now), true);
  assert.equal(formatDisappearingLabel(0), 'Kapalı');
  assert.equal(formatDisappearingLabel(3600), '1 saat');
  assert.equal(formatDisappearingLabel(86400), '24 saat');
  assert.equal(formatDisappearingLabel(604800), '7 gün');
});

test('normalizeDesiredHandle validates permanent usernames cleanly', () => {
  assert.deepEqual(normalizeDesiredHandle('@Yavuz_38'), { ok: true, handle: '@yavuz_38' });
  assert.equal(normalizeDesiredHandle('ab').ok, false);
  assert.equal(normalizeDesiredHandle('kullanıcı adı').ok, false);
  assert.equal(normalizeDesiredHandle('').ok, false);
});

test('splitTextWithLinks parses http(s) and www links cleanly and ignores unsafe schemes', () => {
  assert.deepEqual(splitTextWithLinks('Selam nasılsın?'), [
    { type: 'text', value: 'Selam nasılsın?' },
  ]);

  assert.deepEqual(splitTextWithLinks('Bak: https://example.com/a?x=1, sonra gel.'), [
    { type: 'text', value: 'Bak: ' },
    { type: 'link', value: 'https://example.com/a?x=1', href: 'https://example.com/a?x=1' },
    { type: 'text', value: ', sonra gel.' },
  ]);

  assert.deepEqual(splitTextWithLinks('Site www.openai.com.'), [
    { type: 'text', value: 'Site ' },
    { type: 'link', value: 'www.openai.com', href: 'https://www.openai.com/' },
    { type: 'text', value: '.' },
  ]);

  const wiki = splitTextWithLinks('(https://tr.wikipedia.org/wiki/Test_(yaz%C4%B1l%C4%B1m))');
  assert.deepEqual(wiki, [
    { type: 'text', value: '(' },
    {
      type: 'link',
      value: 'https://tr.wikipedia.org/wiki/Test_(yaz%C4%B1l%C4%B1m)',
      href: 'https://tr.wikipedia.org/wiki/Test_(yaz%C4%B1l%C4%B1m)',
    },
    { type: 'text', value: ')' },
  ]);

  assert.deepEqual(splitTextWithLinks('javascript:alert(1) test'), [
    { type: 'text', value: 'javascript:alert(1) test' },
  ]);
});

test('getMessageDateLabel formats Bugün, Dün, and full Turkish dates', () => {
  const now = new Date(2026, 11, 27, 15, 0).getTime();
  assert.equal(getMessageDateLabel(new Date(2026, 11, 27, 9, 30).getTime(), now), 'Bugün');
  assert.equal(getMessageDateLabel(new Date(2026, 11, 26, 22, 0).getTime(), now), 'Dün');
  assert.equal(getMessageDateLabel(new Date(2026, 10, 5, 10, 0).getTime(), now), '5 Kasım');
  assert.equal(getMessageDateLabel(new Date(2025, 0, 12, 10, 0).getTime(), now), '12 Ocak 2025');
});

test('isQuietHoursActive handles same-day and overnight quiet windows', () => {
  assert.equal(
    isQuietHoursActive({ enabled: false, start: '23:00', end: '08:00' }, new Date(2026, 0, 1, 23, 30)),
    false
  );
  assert.equal(
    isQuietHoursActive({ enabled: true, start: '23:00', end: '08:00' }, new Date(2026, 0, 1, 23, 30)),
    true
  );
  assert.equal(
    isQuietHoursActive({ enabled: true, start: '23:00', end: '08:00' }, new Date(2026, 0, 1, 7, 59)),
    true
  );
  assert.equal(
    isQuietHoursActive({ enabled: true, start: '23:00', end: '08:00' }, new Date(2026, 0, 1, 14, 0)),
    false
  );
  assert.equal(
    isQuietHoursActive({ enabled: true, start: '13:00', end: '15:00' }, new Date(2026, 0, 1, 13, 15)),
    true
  );
});

test('exportChat formats TXT, JSON, and sanitizes filenames cleanly', () => {
  assert.equal(sanitizeExportFilename('SkyNet #Genel Sohbet!'), 'skynet_genel_sohbet');
  const sample = [
    {
      id: 'm1',
      sender: 'me' as const,
      text: 'Merhaba dünya',
      time: '12:30',
      type: 'text' as const,
      createdAtMs: new Date(2026, 11, 27, 12, 30).getTime(),
    },
    {
      id: 'm2',
      sender: 'other' as const,
      authorName: 'Deniz',
      text: 'Harika fotoğraf!',
      time: '12:31',
      type: 'image' as const,
      mediaUrls: ['https://example.com/1.jpg', 'https://example.com/2.jpg'],
      quote: { messageId: 'm1', author: 'Sen', text: 'Merhaba dünya' },
      edited: true,
    },
  ];
  const txt = formatChatAsTxt('#Genel', sample, 'Yavuz');
  assert.match(txt, /SkyNet Sohbet Yedeği: #Genel/);
  assert.match(txt, /Yavuz: Merhaba dünya/);
  assert.match(txt, /\[2 Fotoğraf Albümü\] Harika fotoğraf! \(düzenlendi\)/);
  assert.match(txt, /Yanıt → Sen/);

  const json = JSON.parse(formatChatAsJson('#Genel', sample, 'Yavuz'));
  assert.equal(json.messageCount, 2);
  assert.equal(json.messages[0].author, 'Yavuz');
  assert.equal(json.messages[1].quote.messageId, 'm1');
});

test('story ring helpers track seen state per item and ignore legacy user-level keys', () => {
  const items = [
    { id: 'st-1', viewerIds: ['u-me'] },
    { id: 'st-2', viewerIds: [] },
  ];
  // Legacy user-level key `story-friend` must NOT suppress the unseen ring for `st-2`
  assert.equal(isStoryItemSeen(items[0], ['story-friend'], 'u-me'), true);
  assert.equal(isStoryItemSeen(items[1], ['story-friend'], 'u-me'), false);
  assert.equal(hasUnseenStoryItems(items, ['story-friend'], 'u-me'), true);
  assert.equal(getFirstUnseenStoryIndex(items, ['story-friend'], 'u-me'), 1);

  // Once `st-2` is also seen locally, the ring turns seen and index resets to 0
  assert.equal(hasUnseenStoryItems(items, ['st-2'], 'u-me'), false);
  assert.equal(getFirstUnseenStoryIndex(items, ['st-2'], 'u-me'), 0);
});

test('isStoryActive respects explicit expiresAtMs for 6/12/24h stories', () => {
  const now = 1_700_000_000_000;
  const sixHours = 6 * 3600 * 1000;
  assert.equal(isStoryActive(now - 7 * 3600 * 1000, now, now - 3600 * 1000), false);
  assert.equal(isStoryActive(now - 2 * 3600 * 1000, now, now + sixHours - 2 * 3600 * 1000), true);
});

test('extractFirstLinkPreview parses rich metadata safely and ignores unsafe URLs', () => {
  assert.equal(extractFirstLinkPreview('Selam nasılsın?'), null);
  assert.equal(extractFirstLinkPreview('javascript:alert(1)'), null);

  const gh = extractFirstLinkPreview('Projeye bak: https://github.com/facebook/react harika!');
  assert.ok(gh);
  assert.equal(gh.siteName, 'GitHub');
  assert.equal(gh.title, 'facebook/react');
  assert.equal(gh.accent, 'github');

  const yt = extractFirstLinkPreview('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.ok(yt);
  assert.equal(yt.siteName, 'YouTube');
  assert.equal(yt.accent, 'youtube');
});

test('getRoomMessageReaders excludes sender and returns only members whose lastReadAt covers message', () => {
  const members = [
    { uid: 'me', lastReadAtMs: 5000 },
    { uid: 'a', lastReadAtMs: 2500 },
    { uid: 'b', lastReadAtMs: 1000 },
    { uid: 'c', lastReadAtMs: 2000 },
  ];
  const readers = getRoomMessageReaders(members, 2000, 'me');
  assert.deepEqual(
    readers.map((r) => r.uid),
    ['a', 'c']
  );
  assert.deepEqual(getRoomMessageReaders(members, undefined, 'me'), []);
});

test('getMentionQueryAtCursor detects active @mention tokens cleanly', () => {
  assert.deepEqual(getMentionQueryAtCursor('Selam @ya', 9), { query: 'ya', start: 6, end: 9 });
  assert.deepEqual(getMentionQueryAtCursor('@', 1), { query: '', start: 0, end: 1 });
  assert.equal(getMentionQueryAtCursor('mail@example.com', 16), null);
  assert.equal(getMentionQueryAtCursor('Selam @ali nasılsın', 19), null);
});

test('doesTextMentionHandle matches @handle boundaries case-insensitively', () => {
  assert.equal(doesTextMentionHandle('Hey @Yavuz bakabilir misin?', '@yavuz'), true);
  assert.equal(doesTextMentionHandle('@yavuz_2 selam', 'yavuz'), false);
  assert.equal(doesTextMentionHandle('Normal mesaj', '@yavuz'), false);
  assert.equal(doesTextMentionHandle('Bana @yavuz, yaz!', '@Yavuz'), true);
});

test('classifyCallQuality classifies RTT and packet loss thresholds accurately', () => {
  assert.equal(classifyCallQuality(42, 0.2), 'good');
  assert.equal(classifyCallQuality(190, 0.5), 'fair');
  assert.equal(classifyCallQuality(60, 3.5), 'fair');
  assert.equal(classifyCallQuality(420, 1), 'poor');
  assert.equal(classifyCallQuality(50, 9.2), 'poor');
  assert.equal(classifyCallQuality(null, null), 'good');
});

test('normalizeProfileUrl accepts valid http(s) or bare domains and blocks unsafe schemes', () => {
  assert.equal(normalizeProfileUrl('github.com/skynet'), 'https://github.com/skynet');
  assert.equal(normalizeProfileUrl('https://example.org/me'), 'https://example.org/me');
  assert.equal(normalizeProfileUrl('javascript:alert(1)'), null);
  assert.equal(normalizeProfileUrl('data:text/html,hi'), null);
  assert.equal(normalizeProfileUrl('not a domain'), null);
  assert.equal(normalizeProfileUrl('   '), null);
});

test('normalizeInterestTags strips #, deduplicates, and caps at 8 tags', () => {
  assert.deepEqual(
    normalizeInterestTags(['#Müzik', 'müzik', ' Oyun ', '', 'Kod', 'Sanat', 'Fotoğraf', 'Sinema', 'Kitap', 'Kahve', 'Extra']),
    ['Müzik', 'Oyun', 'Kod', 'Sanat', 'Fotoğraf', 'Sinema', 'Kitap', 'Kahve']
  );
  assert.deepEqual(normalizeInterestTags('#tasarım, yazılım, #Tasarım'), ['tasarım', 'yazılım']);
});

test('computeTimedMuteUntilMs handles 1h, 8h, and morning presets cleanly', () => {
  const evening = new Date(2026, 5, 10, 22, 15).getTime();
  assert.equal(computeTimedMuteUntilMs('1h', evening), evening + 3600000);
  assert.equal(computeTimedMuteUntilMs('8h', evening), evening + 8 * 3600000);
  const morningFromEvening = new Date(computeTimedMuteUntilMs('morning', evening));
  assert.equal(morningFromEvening.getDate(), 11);
  assert.equal(morningFromEvening.getHours(), 8);
  assert.equal(isTimedMuteActive(evening + 60000, evening), true);
  assert.equal(isTimedMuteActive(evening - 1000, evening), false);
  assert.match(formatMuteUntilLabel(evening + 30 * 60000, evening), /30 dk kaldı/);
});

test('mergePinnedMessages deduplicates, prepends, caps size, and removes by id', () => {
  const list = mergePinnedMessages(
    [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B' },
    ],
    { id: 'b', text: 'B-new' },
    2
  );
  assert.deepEqual(list, [
    { id: 'b', text: 'B-new' },
    { id: 'a', text: 'A' },
  ]);
  assert.deepEqual(removePinnedMessage(list, 'b'), [{ id: 'a', text: 'A' }]);
});

test('filterMissedCalls keeps only missed and declined records', () => {
  const calls = [
    { id: '1', status: 'ended' },
    { id: '2', status: 'missed' },
    { id: '3', status: 'declined' },
    { id: '4', status: 'active' },
  ];
  assert.deepEqual(
    filterMissedCalls(calls).map((c) => c.id),
    ['2', '3']
  );
});
