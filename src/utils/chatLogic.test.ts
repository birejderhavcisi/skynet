import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORY_TTL_MS,
  applyPollVote,
  buildLocationMapUrl,
  computeDmReadStatus,
  generateInviteCode,
  getMyReactionsFromMap,
  isPeerBlocked,
  isStoryActive,
  toggleUserReaction,
  validateRoomJoinCode,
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
