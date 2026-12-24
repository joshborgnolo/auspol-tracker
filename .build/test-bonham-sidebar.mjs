#!/usr/bin/env node
// Bonham prints whichever party leads first; the stored series is always ALP's share.
import assert from "node:assert/strict";
import test from "node:test";
import { parseSidebar, figureOk } from "./bonham-sidebar-shared.mjs";

const page = (figure, stamp, shadow) => `Site navigation Federal 2PP Polling Aggregate ${figure} ` +
  `This is a "what the polls say", not a prediction. Last update ${stamp} For methods see here. ` +
  `One Nation Shadow-2PP Estimate ${shadow} Upcoming elections`;

test("Labor-led widgets keep their original meaning", () => {
  const p = parseSidebar(page("52.3-47.7 TO ALP", "30 Sep (Essential)", "51.8-48.2 TO ALP vs ON"));
  assert.equal(p.alp, 52.3);
  assert.equal(p.lnp, 47.7);
  assert.equal(p.shadow, 51.8);
  assert.equal(p.stamp.day, 30);
  assert.equal(p.stamp.mon, 9);
  assert.equal(p.stamp.house, "Essential");
  assert.ok(figureOk(p));
});

test("the current Coalition-led classic widget is reversed into Labor's share", () => {
  const p = parseSidebar(page("50.7-49.3 TO COALITION", "16 Dec (Essential, YouGov, Redbridge/Accent MRP, minor data entry correction)", "50.0-50.0 TO ON vs ALP"));
  assert.equal(p.alp, 49.3);
  assert.equal(p.lnp, 50.7);
  assert.equal(p.shadow, 50);
  assert.equal(p.stamp.day, 16);
  assert.equal(p.stamp.mon, 12);
  assert.equal(p.stamp.house, "Essential, YouGov, Redbridge/Accent MRP, minor data entry correction");
  assert.ok(figureOk(p));
});

test("a One Nation-led shadow maps its second figure to Labor", () => {
  const p = parseSidebar(page("52.3-47.7 TO ALP", "30 Sep (Essential)", "51.8-48.2 TO ON vs ALP"));
  assert.equal(p.shadow, 48.2);
});

test("an unknown winner or repeated shadow pairing is not guessed at", () => {
  assert.equal(parseSidebar(page("50.7-49.3 TO GREENS", "16 Dec (Essential)", "50.0-50.0 TO ON vs ALP")), null);
  assert.equal(parseSidebar(page("52.3-47.7 TO ALP", "30 Sep (Essential)", "51.8-48.2 TO ON vs ON")).shadow, null);
});

test("the sum-to-100 guard still rejects a malformed pair", () => {
  const p = parseSidebar(page("52.3-47.0 TO ALP", "30 Sep (Essential)", "51.8-48.2 TO ALP vs ON"));
  assert.equal(figureOk(p), false);
});

test("the old-term widget and a widget-free page still return null", () => {
  assert.equal(parseSidebar("Federal 2PP Aggregated Polling Estimate (By 2022 Election Preferences) 52-48 to ALP"), null);
  assert.equal(parseSidebar("No polling widgets here"), null);
});
