import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeLinks, siteLimit, socialLimit } from "../lib/profile-links.ts";

function links(sites: number, social: number) {
  return {
    sites: Array.from({ length: sites }, (_, i) => ({
      label: `Project ${i}`,
      url: `https://example.com/project/${i}`,
    })),
    social: Array.from(
      { length: social },
      (_, i) => `https://example.org/account/${i}`,
    ),
  };
}

test("allows up to eight website/project links and eight social links", () => {
  assert.equal(siteLimit, 8);
  assert.equal(socialLimit, 8);
  assert.deepEqual(normalizeLinks(links(8, 8)), links(8, 8));
  assert.deepEqual(normalizeLinks(links(0, 0)), links(0, 0));
});

test("rejects a ninth link in either section, even when the other is empty", () => {
  assert.throws(() => normalizeLinks(links(9, 0)), RangeError);
  assert.throws(() => normalizeLinks(links(0, 9)), RangeError);
});
