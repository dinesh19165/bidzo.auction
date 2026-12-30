import assert from 'node:assert/strict';
import test from 'node:test';
import { submitGlobalProductSearch, submitGlobalProductSearchOnKey } from '../src/utils/globalProductSearch';

test('submits the existing search results route when Enter is pressed', () => {
  const paths: string[] = [];
  const submit = () => submitGlobalProductSearch('  blue chair  ', '', (path) => paths.push(path));

  assert.equal(submitGlobalProductSearchOnKey('Enter', submit), true);
  assert.deepEqual(paths, ['/search?page=0&q=blue+chair']);
});

test('submits the existing search results route when the search icon is clicked', () => {
  const paths: string[] = [];

  assert.equal(submitGlobalProductSearch('desk lamp', '12', (path) => paths.push(path)), true);
  assert.deepEqual(paths, ['/search?page=0&q=desk+lamp&categoryId=12']);
});

test('typing does not submit or navigate before Enter', () => {
  const paths: string[] = [];
  const submit = () => submitGlobalProductSearch('keyboard', '', (path) => paths.push(path));

  for (const key of ['k', 'e', 'y', 'b', 'o', 'a', 'r', 'd']) {
    assert.equal(submitGlobalProductSearchOnKey(key, submit), false);
  }
  assert.deepEqual(paths, []);
});

test('does not submit an empty search, even when a category is selected', () => {
  const paths: string[] = [];

  assert.equal(submitGlobalProductSearch('   ', '12', (path) => paths.push(path)), false);
  assert.deepEqual(paths, []);
});
