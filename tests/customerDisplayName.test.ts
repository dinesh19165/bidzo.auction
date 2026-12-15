import assert from 'node:assert/strict';
import test from 'node:test';
import { getCustomerDisplayName, getWinningBidDisplayName, isVerifiedAuctionWinner } from '../src/utils/customerDisplayName';

test('joins and trims the winner first and last name', () => {
  assert.equal(getCustomerDisplayName({ firstName: '  q31313 ', lastName: ' qfwefwdwr  ' }), 'q31313 qfwefwdwr');
});

test('uses a public bid display name when the winner profile name is missing', () => {
  assert.equal(
    getCustomerDisplayName({ displayName: null }, { displayName: '  Bidder   Name ' }),
    'Bidder Name',
  );
});

test('matches the official winning bid ID when it appears second in newest-first history', () => {
  const bids = [
    { bidId: 12, bidderDisplayName: 'Newest bidder' },
    { bidId: 11, bidderDisplayName: 'dhrama naidu' },
    { bidId: 10, bidderDisplayName: 'Earlier bidder' },
  ];

  assert.equal(getWinningBidDisplayName(11, bids), 'dhrama naidu');
});

test('matches the official winning bid ID when it appears first in history', () => {
  const bids = [
    { bidId: 11, bidderDisplayName: 'dhrama naidu' },
    { bidId: 10, bidderDisplayName: 'Earlier bidder' },
  ];

  assert.equal(getWinningBidDisplayName(11, bids), 'dhrama naidu');
});

test('does not use another bidder name when the official winning bid has no display name', () => {
  const bids = [
    { bidId: 12, bidderDisplayName: 'Newest bidder' },
    { bidId: 11, bidderDisplayName: null },
    { bidId: 10, bidderDisplayName: 'Earlier bidder' },
  ];

  assert.equal(getWinningBidDisplayName(11, bids), 'Customer');
});

test('prefers the matched winning bid name over a fallback winner label', () => {
  const bids = [
    { bidId: 12, bidderDisplayName: 'Newest bidder' },
    { bidId: 11, bidderDisplayName: 'dhrama naidu' },
  ];

  assert.equal(
    getWinningBidDisplayName(11, bids, { displayName: 'Customer' }),
    'dhrama naidu',
  );
});

test('supports the existing id field when the bid response omits bidId', () => {
  const bids = [{ id: 11, bidderDisplayName: 'dhrama naidu' }];

  assert.equal(getWinningBidDisplayName(11, bids), 'dhrama naidu');
});

test('uses Customer when names are missing or contain private identifiers', () => {
  assert.equal(getCustomerDisplayName({}), 'Customer');
  assert.equal(getCustomerDisplayName({ displayName: '233' }), 'Customer');
  assert.equal(getCustomerDisplayName({ displayName: 'winner ID 233' }), 'Customer');
  assert.equal(getCustomerDisplayName({ displayName: 'private@example.com' }), 'Customer');
  assert.equal(getCustomerDisplayName({ displayName: '+1 (415) 555-0199' }), 'Customer');
  assert.equal(getCustomerDisplayName({ displayName: '***-***-0199' }), 'Customer');
});

test('celebrates only for the authenticated customer confirmed as winner of this ended auction', () => {
  const user = { id: '233', type: 'customer' };
  const winner = { auctionId: 25, winnerId: 233 };

  assert.equal(isVerifiedAuctionWinner('ENDED', true, 25, user, winner), true);
  assert.equal(isVerifiedAuctionWinner('RUNNING', true, 25, user, winner), false);
  assert.equal(isVerifiedAuctionWinner('CANCELLED', true, 25, user, winner), false);
  assert.equal(isVerifiedAuctionWinner('ENDED', true, 25, { id: '234', type: 'customer' }, winner), false);
  assert.equal(isVerifiedAuctionWinner('ENDED', true, 25, null, winner), false);
  assert.equal(isVerifiedAuctionWinner('ENDED', false, 25, user, winner), false);
  assert.equal(isVerifiedAuctionWinner('ENDED', true, 26, user, winner), false);
  assert.equal(isVerifiedAuctionWinner('ENDED', true, 25, { id: '233', type: 'vendor' }, winner), false);
  assert.equal(isVerifiedAuctionWinner('ENDED', true, 25, user, null), false);
});
